// Web MIDI transport + DJTT SysEx framing for the Midi Fighter Twister.
// All wire conventions documented in PROTOCOL.md.

import { MFR, CMD, DEVICE_NAME_MATCH, PART_MAX, G_TAG, E_TAG } from "./constants.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class MFTDevice {
  constructor({ onCC, onNote } = {}) {
    this.access = null;
    this.input = null;
    this.output = null;
    this.pending = []; // [{ match, resolve, reject, timer }]
    this.onCC = onCC ?? (() => {});
    this.onNote = onNote ?? (() => {});
  }

  get connected() {
    return !!this.output;
  }

  async connect() {
    if (!navigator.requestMIDIAccess) {
      throw new Error("Web MIDI API not supported in this browser.");
    }
    this.access = await navigator.requestMIDIAccess({ sysex: true });
    for (const i of this.access.inputs.values()) {
      if (i.name && i.name.includes(DEVICE_NAME_MATCH)) this.input = i;
    }
    for (const o of this.access.outputs.values()) {
      if (o.name && o.name.includes(DEVICE_NAME_MATCH)) this.output = o;
    }
    if (!this.input || !this.output) {
      throw new Error(
        `Device "${DEVICE_NAME_MATCH}" not found. Plug it in directly (no USB hub) and reload.`,
      );
    }
    this.input.onmidimessage = (evt) => this._onMidiMessage(evt);
  }

  disconnect() {
    for (const p of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error("Disconnected"));
    }
    this.pending = [];
    if (this.input) {
      try {
        this.input.onmidimessage = null;
      } catch {}
    }
    this.input = null;
    this.output = null;
    this.access = null;
  }

  _onMidiMessage(evt) {
    const data = evt.data;
    if (data.length < 2) return;
    if (data[0] === 0xf0) {
      for (let i = 0; i < this.pending.length; i++) {
        const p = this.pending[i];
        if (p.match(data)) {
          this.pending.splice(i, 1);
          clearTimeout(p.timer);
          p.resolve(data);
          return;
        }
      }
    } else if (data.length >= 3) {
      const status = data[0] & 0xf0;
      const ch = (data[0] & 0x0f) + 1; // 1-indexed
      if (status === 0xb0) {
        this.onCC(ch, data[1], data[2]);
      } else if (status === 0x90 || status === 0x80) {
        this.onNote(ch, data[1], status === 0x80 ? 0 : data[2]);
      }
    }
  }

  _sendSysEx(payload) {
    const msg = new Uint8Array([0xf0, ...MFR, ...payload, 0xf7]);
    this.output.send(msg);
  }

  _expect(matchFn, timeoutMs = 1500) {
    return new Promise((resolve, reject) => {
      const p = { match: matchFn, resolve, reject };
      p.timer = setTimeout(() => {
        const idx = this.pending.indexOf(p);
        if (idx >= 0) this.pending.splice(idx, 1);
        reject(new Error("Timeout waiting for device response"));
      }, timeoutMs);
      this.pending.push(p);
    });
  }

  // Strip F0/F7 framing and verify DJTT manufacturer + command.
  // Returns the inner bytes after MFR, or null if shape doesn't match.
  _unwrap(data, expectedCmd) {
    if (data[0] !== 0xf0) return null;
    if (data[data.length - 1] !== 0xf7) return null;
    if (data[1] !== MFR[0] || data[2] !== MFR[1] || data[3] !== MFR[2]) return null;
    if (expectedCmd != null && data[4] !== expectedCmd) return null;
    return data.slice(5, data.length - 1);
  }

  async identify() {
    // Universal Non-Realtime Identity Request
    this.output.send(new Uint8Array([0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]));
    const data = await this._expect(
      (d) => d[0] === 0xf0 && d[1] === 0x7e && d[3] === 0x06 && d[4] === 0x02,
    );
    return {
      manufacturer: [data[5], data[6], data[7]],
      family: data[8] | (data[9] << 7),
      model: data[10] | (data[11] << 7),
      fwYear: (data[12] << 8) | data[13],
      fwMonth: data[14],
      fwDay: data[15],
    };
  }

  async pullGlobals() {
    this._sendSysEx([CMD.PULL_CONF, 0x00]);
    const data = await this._expect((d) => {
      const inner = this._unwrap(d, CMD.PULL_CONF);
      return inner && inner[0] === 0x01;
    });
    const inner = this._unwrap(data, CMD.PULL_CONF);
    return this._decodePairs(inner.slice(1), G_TAG);
  }

  async pullEncoder(idx) {
    const tag = idx + 1;
    this._sendSysEx([CMD.BULK_XFER, 0x01, tag]);
    const parts = [];
    let totalParts = 1;
    while (parts.length < totalParts) {
      const data = await this._expect((d) => {
        const inner = this._unwrap(d, CMD.BULK_XFER);
        return inner && inner[0] === 0x00 && inner[1] === tag;
      }, 1500);
      const inner = this._unwrap(data, CMD.BULK_XFER);
      // [0x00, tag, part, total, size, ...payload]
      parts.push({ part: inner[2], data: inner.slice(5, 5 + inner[4]) });
      totalParts = inner[3];
    }
    parts.sort((a, b) => a.part - b.part);
    const flat = [];
    for (const p of parts) for (const b of p.data) flat.push(b);
    return this._decodePairs(flat, E_TAG);
  }

  // PUSH_CONF rewrites ALL global fields; any tag NOT present in the message
  // gets written as zero. We always send the full global table — the caller
  // is expected to pass the merged snapshot. The device auto-echoes a
  // PULL_CONF response; we wait for it as an ack but don't fail if it
  // doesn't arrive in time.
  async pushGlobals(merged) {
    const payload = [CMD.PUSH_CONF];
    for (const name of Object.keys(G_TAG)) {
      const val = merged[name];
      if (val == null) continue;
      payload.push(G_TAG[name], val & 0x7f);
    }
    this._sendSysEx(payload);
    try {
      await this._expect((d) => {
        const inner = this._unwrap(d, CMD.PULL_CONF);
        return inner && inner[0] === 0x01;
      }, 2000);
    } catch {
      // No ack within timeout — caller can re-fetch to verify.
    }
  }

  // Per-encoder push. Sends only the fields in `diff` (firmware merges,
  // leaving omitted fields untouched). Splits into ≤ PART_MAX-byte parts.
  // Side effect to be aware of: bulk-receive disables the LED display until
  // a subsequent PUSH_CONF re-enables it. The orchestrator (main.js) must
  // always finish a push batch with pushGlobals().
  async pushEncoder(idx, diff) {
    const tag = idx + 1;
    const pairs = [];
    for (const [name, val] of Object.entries(diff)) {
      const t = E_TAG[name];
      if (t == null) continue;
      pairs.push(t, val & 0x7f);
    }
    if (!pairs.length) return;
    const totalParts = Math.max(1, Math.ceil(pairs.length / PART_MAX));
    for (let p = 0; p < totalParts; p++) {
      const chunk = pairs.slice(p * PART_MAX, (p + 1) * PART_MAX);
      this._sendSysEx([CMD.BULK_XFER, 0x00, tag, p + 1, totalParts, chunk.length, ...chunk]);
      await sleep(5); // give the EEPROM time to settle
    }
  }

  async factoryReset() {
    this._sendSysEx([CMD.SYSTEM, 0x02]);
    // Device USB-disconnects for ~2 s; no ack possible.
  }

  _decodePairs(bytes, tagMap) {
    const out = {};
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const tag = bytes[i];
      const val = bytes[i + 1];
      for (const [name, t] of Object.entries(tagMap)) {
        if (t === tag) {
          out[name] = val;
          break;
        }
      }
    }
    return out;
  }
}
