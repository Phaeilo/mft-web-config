// Header toolbar — status text, firmware version chip, op-status line,
// connect/fetch/push/discard/load/save/reset buttons.
//
// This is a thin shell: it only owns the DOM references and exposes
// `refreshActionBar()` plus simple setters. Button click handlers are wired
// up in main.js where the orchestration lives.

export class Toolbar {
  constructor() {
    this.statusEl = document.getElementById("status");
    this.fwInfoEl = document.getElementById("fw-info");
    this.opStatusEl = document.getElementById("op-status");
    this.btn = {
      fetch: document.getElementById("btn-fetch"),
      push: document.getElementById("btn-push"),
      discard: document.getElementById("btn-discard"),
      load: document.getElementById("btn-load"),
      save: document.getElementById("btn-save"),
      connect: document.getElementById("btn-connect"),
      reset: document.getElementById("btn-reset"),
      monClear: document.getElementById("btn-monitor-clear"),
    };
    this.fileInput = document.getElementById("file-input");
  }

  setStatus(text, kind = "") {
    this.statusEl.textContent = text;
    this.statusEl.className = kind;
  }

  setOpStatus(text) {
    this.opStatusEl.textContent = text;
  }

  setFirmware(info) {
    if (!info) {
      this.fwInfoEl.textContent = "";
      this.fwInfoEl.classList.add("hidden");
      return;
    }
    const yr = info.fwYear.toString(16);
    const mo = info.fwMonth.toString(16).padStart(2, "0");
    const dy = info.fwDay.toString(16).padStart(2, "0");
    this.fwInfoEl.textContent = `fw ${yr}-${mo}-${dy}`;
    this.fwInfoEl.classList.remove("hidden");
  }

  setConnected(connected) {
    if (connected) {
      this.btn.connect.textContent = "⛓️‍💥";
      this.btn.connect.title = "Disconnect";
    } else {
      this.btn.connect.textContent = "🔗";
      this.btn.connect.title = "Connect to Midi Fighter Twister";
    }
    this.btn.fetch.disabled = !connected;
    this.btn.reset.disabled = !connected;
  }

  refreshActionBar({ dirty, hasState, hasOutput }) {
    this.btn.push.disabled = !dirty || !hasOutput;
    this.btn.discard.disabled = !dirty;
    this.btn.load.disabled = !hasOutput;
    this.btn.save.disabled = !hasState;
  }
}
