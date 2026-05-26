// App entry — wires the device transport, config state and UI views
// together, and owns the high-level fetch/push/save/load/reset workflows.

import { MFTDevice } from "./midi.js";
import { ConfigState } from "./state.js";
import { buildMfs, parseMfs } from "./mfs.js";

import { ColorPicker } from "./ui/colorpicker.js";
import { MidiMonitor } from "./ui/monitor.js";
import { GlobalsPanel } from "./ui/globals.js";
import { EncoderTable } from "./ui/encoders.js";
import { Toolbar } from "./ui/toolbar.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class App {
  constructor() {
    this.toolbar = new Toolbar();
    this.picker = new ColorPicker(
      document.getElementById("color-picker-popup"),
      document.getElementById("color-picker-backdrop"),
    );
    this.monitor = new MidiMonitor(document.getElementById("monitor-wrap"));

    this.device = new MFTDevice({
      onCC: (ch, num, val) => this.monitor.update(ch, "CC", num, val),
      onNote: (ch, num, val) => this.monitor.update(ch, "Note", num, val),
    });
    this.fw = null;

    this.state = new ConfigState(() => this._refreshActionBar());
    this.globals = new GlobalsPanel(document.getElementById("globals-grid"), this.state);
    this.encoders = new EncoderTable(document.getElementById("enc-tbody"), this.state, this.picker);

    this._bindButtons();
    this._refreshActionBar();
  }

  // ── State → UI sync ──────────────────────────────────────────────────────

  _refreshActionBar() {
    this.toolbar.refreshActionBar({
      dirty: this.state.isDirty(),
      hasState: !!this.state.device,
      hasOutput: this.device.connected,
    });
  }

  _renderAll() {
    this.globals.render();
    this.encoders.render();
    this._refreshActionBar();
  }

  // ── Workflows ────────────────────────────────────────────────────────────

  async connect() {
    if (this.device.connected) return this.disconnect();
    this.toolbar.setStatus("Connecting…");
    try {
      await this.device.connect();
      this.toolbar.setStatus(this.device.input.name, "ok");
      this.toolbar.setConnected(true);
      this.toolbar.setOpStatus("Identifying…");
      this.fw = await this.device.identify();
      this.toolbar.setFirmware(this.fw);
      document.getElementById("help").classList.add("hidden");
      this.toolbar.setOpStatus("Identified. Click 'Fetch from Device' to load current settings.");
      await this.fetchAll();
    } catch (err) {
      this.toolbar.setStatus("Error: " + err.message, "err");
      this.toolbar.setOpStatus("");
      console.error(err);
      if (this.device.output && !this.fw) this.disconnect();
    }
  }

  disconnect() {
    this.device.disconnect();
    this.fw = null;
    this.state.reset();
    this.toolbar.setFirmware(null);
    this.toolbar.setConnected(false);
    document.getElementById("globals-section").classList.add("hidden");
    document.getElementById("encoders-section").classList.add("hidden");
    document.body.classList.remove("connected");
    this.monitor.clear();
    document.getElementById("help").classList.remove("hidden");
    this.toolbar.setStatus("Not connected");
    this.toolbar.setOpStatus("");
  }

  async fetchAll() {
    this.toolbar.setOpStatus("Pulling globals…");
    const globals = await this.device.pullGlobals();
    const encoders = new Array(64).fill(null);
    for (let i = 0; i < 64; i++) {
      this.toolbar.setOpStatus(`Pulling encoder ${i + 1}/64…`);
      try {
        encoders[i] = await this.device.pullEncoder(i);
      } catch (err) {
        console.warn(`encoder ${i} pull failed:`, err);
        encoders[i] = {};
      }
      await sleep(3);
    }
    this.state.setDeviceSnapshot(globals, encoders);
    document.getElementById("globals-section").classList.remove("hidden");
    document.getElementById("encoders-section").classList.remove("hidden");
    document.body.classList.add("connected");
    this._renderAll();
    this.toolbar.setOpStatus("Fetched.");
  }

  async pushEdits() {
    const gKeys = Object.keys(this.state.globalEditDiff());
    const eDiffs = this.state.encoderEditDiffs();
    const eKeys = Object.keys(eDiffs);

    this.toolbar.setOpStatus(
      `Sending ${gKeys.length} global edit(s) and ${eKeys.length} encoder edit(s)…`,
    );
    try {
      // Encoders first — bulk-receive disables the LED display.
      let count = 0;
      for (const k of eKeys) {
        const idx = parseInt(k, 10);
        await this.device.pushEncoder(idx, eDiffs[idx]);
        count++;
        this.toolbar.setOpStatus(`Sent encoder ${count}/${eKeys.length}…`);
      }
      // Always finish with PUSH_CONF — applies global edits AND re-enables
      // the display (the only command that calls refresh_display()).
      if (gKeys.length || eKeys.length) {
        this.toolbar.setOpStatus("Finalising (globals + display refresh)…");
        await this.device.pushGlobals(this.state.mergedGlobalsForPush());
      }
      this.state.commitEditsToDevice();
      this._renderAll();
      this.toolbar.setOpStatus("Sent. (Tip: 'Fetch from Device' to verify.)");
    } catch (err) {
      this.toolbar.setOpStatus("Send failed: " + err.message);
      console.error(err);
    }
  }

  saveFile() {
    if (!this.state.device) return;
    const { globals, encoders } = this.state.snapshotForFile();
    const buf = buildMfs(globals, encoders);
    const blob = new Blob([buf], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mft-config.mfs";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.toolbar.setOpStatus(`Saved mft-config.mfs (${buf.length} bytes).`);
  }

  async loadFile(file) {
    if (!this.state.device) {
      this.toolbar.setOpStatus("Load aborted: device state not available — fetch first.");
      return;
    }
    let parsed;
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      parsed = parseMfs(buf);
    } catch (err) {
      this.toolbar.setOpStatus(`Load failed: ${err.message}`);
      console.error(err);
      return;
    }
    if (parsed.validElements !== 64) {
      const msg =
        `File has ${parsed.validElements} valid encoder element(s), expected 64. ` +
        `This may not be a Midi Fighter Twister config. Load anyway?`;
      if (!confirm(msg)) return;
    }
    this.state.loadFromFile(parsed);
    this._renderAll();
    const gCount = Object.keys(this.state.globalEditDiff()).length;
    const eCount = Object.keys(this.state.encoderEditDiffs()).length;
    this.toolbar.setOpStatus(
      `Loaded "${file.name}" — ${gCount} global + ${eCount} encoder field(s) differ from device. Press ⬆️ to push.`,
    );
  }

  async factoryReset() {
    if (!confirm("FACTORY RESET will erase all settings on the device and reboot it. Continue?"))
      return;
    if (!confirm("Are you sure? This cannot be undone.")) return;
    this.toolbar.setOpStatus("Sending factory reset… device will reboot.");
    try {
      await this.device.factoryReset();
      this.disconnect();
      this.toolbar.setOpStatus(
        "Factory reset sent. Device USB-disconnects for ~2 s. Click Connect again once it re-enumerates.",
      );
    } catch (err) {
      this.toolbar.setOpStatus("Factory reset failed: " + err.message);
      console.error(err);
    }
  }

  // ── Button wiring ────────────────────────────────────────────────────────

  _bindButtons() {
    const t = this.toolbar.btn;

    t.connect.addEventListener("click", () => this.connect());

    t.fetch.addEventListener("click", async () => {
      if (this.state.isDirty() && !confirm("You have unsaved edits. Discard them and re-fetch?"))
        return;
      try {
        await this.fetchAll();
      } catch (err) {
        this.toolbar.setOpStatus("Fetch failed: " + err.message);
        console.error(err);
      }
    });

    t.push.addEventListener("click", () => this.pushEdits());

    t.discard.addEventListener("click", () => {
      if (!confirm("Discard all pending edits?")) return;
      this.state.discardEdits();
      this._renderAll();
      this.toolbar.setOpStatus("Edits discarded.");
    });

    t.save.addEventListener("click", () => this.saveFile());

    t.load.addEventListener("click", () => {
      if (this.state.isDirty() && !confirm("Discard pending edits and load file?")) return;
      this.toolbar.fileInput.click();
    });
    this.toolbar.fileInput.addEventListener("change", async (evt) => {
      const file = evt.target.files[0];
      evt.target.value = ""; // allow re-loading the same file later
      if (file) await this.loadFile(file);
    });

    t.reset.addEventListener("click", () => this.factoryReset());
    t.monClear.addEventListener("click", () => this.monitor.clear());
  }
}

new App();
