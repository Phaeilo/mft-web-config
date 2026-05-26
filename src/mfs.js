// .mfs file format — see PROTOCOL.md §10. The container is shared across the
// DJTT Midi Fighter line; the payload semantics here are Twister-specific.

import { G_TAG_INV, E_TAG_INV, ALL_TAG_INV } from "./constants.js";

// Canonical tag orders as written by the 2018+ official utility (v2.1.2).
const MFS_HEAD_TAG_ORDER = [
  0,
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  9, // globals 0..9
  10,
  11,
  12,
  13,
  14,
  15,
  16,
  17,
  18,
  19,
  20,
  21,
  22,
  23,
  24, // encoder snapshot
  31,
  32, // brightness globals
];
const MFS_ENC_TAG_ORDER = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];

export function buildMfs(globals, encoders) {
  const headPairs = [];
  for (const tag of MFS_HEAD_TAG_ORDER) {
    const name = ALL_TAG_INV[tag];
    // Tags 10..24 in the head are decorative "encoder snapshot" bytes that
    // the firmware discards; we mirror encoder 0 so the file matches the
    // official utility byte-for-byte.
    const src = tag >= 10 && tag <= 29 ? encoders[0] || {} : globals;
    headPairs.push(tag, (src[name] ?? 0) & 0x7f);
  }

  const elements = [];
  for (let i = 0; i < 64; i++) {
    const enc = encoders[i] || {};
    const pairs = [];
    for (const tag of MFS_ENC_TAG_ORDER) {
      const name = E_TAG_INV[tag];
      pairs.push(tag, (enc[name] ?? 0) & 0x7f);
    }
    elements.push({ tag: i + 1, version: 1, payload: pairs });
  }

  const total = 2 + headPairs.length + elements.reduce((s, e) => s + 5 + e.payload.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  out[p++] = (headPairs.length >> 8) & 0xff;
  out[p++] = headPairs.length & 0xff;
  for (const b of headPairs) out[p++] = b;
  for (const e of elements) {
    out[p++] = (e.tag >> 8) & 0xff;
    out[p++] = e.tag & 0xff;
    out[p++] = e.version & 0x7f;
    out[p++] = (e.payload.length >> 8) & 0xff;
    out[p++] = e.payload.length & 0xff;
    for (const b of e.payload) out[p++] = b;
  }
  return out;
}

export function parseMfs(buf) {
  if (buf.length < 2) throw new Error("file too short");
  const N = (buf[0] << 8) | buf[1];
  if (2 + N > buf.length) throw new Error("head length overflows file");
  if (N % 2) throw new Error("head payload not pair-aligned");
  const head = buf.subarray(2, 2 + N);

  const globals = {};
  for (let i = 0; i < head.length; i += 2) {
    const name = G_TAG_INV[head[i]];
    if (name) globals[name] = head[i + 1];
    // tags 10..24 in head are decorative, ignored per spec
  }

  const encoders = new Array(64).fill(null).map(() => ({}));
  let pos = 2 + N;
  let elementCount = 0,
    validElements = 0;
  while (pos + 5 <= buf.length) {
    const tag = (buf[pos] << 8) | buf[pos + 1];
    const ver = buf[pos + 2];
    const M = (buf[pos + 3] << 8) | buf[pos + 4];
    if (pos + 5 + M > buf.length)
      throw new Error(`element #${elementCount + 1} payload overflows file`);
    const payload = buf.subarray(pos + 5, pos + 5 + M);
    pos += 5 + M;
    elementCount++;
    if (tag < 1 || tag > 64) continue;
    if (ver !== 1) {
      console.warn(`skipping element tag=${tag}: unknown version ${ver}`);
      continue;
    }
    if (M % 2) {
      console.warn(`skipping element tag=${tag}: odd payload length ${M}`);
      continue;
    }
    const enc = encoders[tag - 1];
    for (let i = 0; i < payload.length; i += 2) {
      const name = E_TAG_INV[payload[i]];
      if (name) enc[name] = payload[i + 1];
    }
    validElements++;
  }
  if (pos !== buf.length) console.warn(`trailing ${buf.length - pos} bytes after last element`);
  return { globals, encoders, elementCount, validElements };
}
