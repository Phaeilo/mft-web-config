// In-memory model of the device's configuration plus a pending-diff layer.
//
// `device`  = the last snapshot fetched from (or pushed to) the device.
// `edits`   = pending changes the user has made but not yet pushed.
//
// `getX()` returns the edit if there is one, otherwise the device value.
// `setX(name, val)` records an edit only if it differs from the device value;
// otherwise it removes the entry, so isDirty() stays accurate.

import { G_TAG, E_TAG } from "./constants.js";

export class ConfigState {
  constructor(onChange = () => {}) {
    this.device = null; // { globals, encoders: [64] } or null
    this.edits = { globals: {}, encoders: {} };
    this.onChange = onChange;
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────

  reset() {
    this.device = null;
    this.edits = { globals: {}, encoders: {} };
    this.onChange();
  }

  setDeviceSnapshot(globals, encoders) {
    this.device = { globals, encoders };
    this.edits = { globals: {}, encoders: {} };
    this.onChange();
  }

  // ── Reads (edit takes precedence over device value) ──────────────────────

  getGlobal(name) {
    if (name in this.edits.globals) return this.edits.globals[name];
    return this.device ? this.device.globals[name] : null;
  }

  getEncoder(idx, name) {
    const e = this.edits.encoders[idx];
    if (e && name in e) return e[name];
    return this.device ? this.device.encoders[idx][name] : null;
  }

  isGlobalModified(name) {
    return name in this.edits.globals;
  }
  isEncoderModified(idx, name) {
    return !!this.edits.encoders[idx] && name in this.edits.encoders[idx];
  }

  // ── Writes ───────────────────────────────────────────────────────────────

  setGlobal(name, val) {
    const orig = this.device ? this.device.globals[name] : null;
    if (val === orig) delete this.edits.globals[name];
    else this.edits.globals[name] = val;
    this.onChange();
  }

  setEncoder(idx, name, val) {
    if (!this.edits.encoders[idx]) this.edits.encoders[idx] = {};
    const orig = this.device ? this.device.encoders[idx][name] : null;
    if (val === orig) delete this.edits.encoders[idx][name];
    else this.edits.encoders[idx][name] = val;
    if (!Object.keys(this.edits.encoders[idx]).length) delete this.edits.encoders[idx];
    this.onChange();
  }

  // Copy the current (edit-or-device) value of (idx, name) to every encoder
  // in the same bank of 16.
  bankCopy(idx, name) {
    const val = this.getEncoder(idx, name);
    if (val == null) return;
    const bankStart = Math.floor(idx / 16) * 16;
    for (let j = bankStart; j < bankStart + 16; j++) {
      this.setEncoder(j, name, val);
    }
  }

  discardEdits() {
    this.edits = { globals: {}, encoders: {} };
    this.onChange();
  }

  // ── Diff helpers ─────────────────────────────────────────────────────────

  isDirty() {
    if (Object.keys(this.edits.globals).length) return true;
    for (const k of Object.keys(this.edits.encoders)) {
      if (Object.keys(this.edits.encoders[k]).length) return true;
    }
    return false;
  }

  // Apply current edits onto the device snapshot — used after a successful
  // push so the UI's "modified" highlight clears.
  commitEditsToDevice() {
    if (!this.device) return;
    Object.assign(this.device.globals, this.edits.globals);
    for (const k of Object.keys(this.edits.encoders)) {
      Object.assign(this.device.encoders[k], this.edits.encoders[k]);
    }
    this.edits = { globals: {}, encoders: {} };
    this.onChange();
  }

  // Edit-only views, for the push orchestrator.
  globalEditDiff() {
    return { ...this.edits.globals };
  }
  encoderEditDiffs() {
    return { ...this.edits.encoders };
  }
  mergedGlobalsForPush() {
    return { ...(this.device?.globals ?? {}), ...this.edits.globals };
  }

  // ── File I/O bridge ──────────────────────────────────────────────────────

  // Full snapshot of every settable field, applying edits — used by .mfs save.
  snapshotForFile() {
    const globals = {};
    for (const name of Object.keys(G_TAG)) globals[name] = this.getGlobal(name) ?? 0;
    const encoders = [];
    for (let i = 0; i < 64; i++) {
      const enc = {};
      for (const name of Object.keys(E_TAG)) enc[name] = this.getEncoder(i, name) ?? 0;
      encoders.push(enc);
    }
    return { globals, encoders };
  }

  // Replace pending edits with a diff between loaded values and the current
  // device snapshot. Caller is responsible for guaranteeing device is loaded.
  loadFromFile(parsed) {
    this.edits = { globals: {}, encoders: {} };
    for (const [name, val] of Object.entries(parsed.globals)) {
      if (this.device.globals[name] !== val) this.edits.globals[name] = val;
    }
    for (let i = 0; i < 64; i++) {
      const diff = {};
      for (const [name, val] of Object.entries(parsed.encoders[i])) {
        if (this.device.encoders[i][name] !== val) diff[name] = val;
      }
      if (Object.keys(diff).length) this.edits.encoders[i] = diff;
    }
    this.onChange();
  }
}
