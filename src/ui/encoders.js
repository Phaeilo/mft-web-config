// The big 64-row encoder table.
//
// Per-cell editing primitives (number, enum-select, checkbox, color) are
// factored into _cell* helpers; the main loop just declares which primitive
// each column uses. Middle-click on any input or color swatch copies the
// current value to all 16 encoders in the same bank.

import {
  ENCODER_COLUMNS,
  ENC_MIDI_TYPES,
  MOVEMENT_TYPES,
  INDICATOR_TYPES,
  ENC_SW_ACTIONS,
} from "../constants.js";
import { colorForIndex, detentColorForIndex } from "../colors.js";

export class EncoderTable {
  constructor(tbodyEl, state, colorPicker) {
    this.tbody = tbodyEl;
    this.state = state;
    this.picker = colorPicker;
  }

  render() {
    this.picker.close();
    this.tbody.innerHTML = "";
    if (!this.state.device) return;

    for (let idx = 0; idx < 64; idx++) {
      const bank = Math.floor(idx / 16) + 1;
      const enc = (idx % 16) + 1;
      if (idx % 16 === 0) {
        this.tbody.appendChild(this._bankDivider(bank));
        this.tbody.appendChild(this._headerRow());
      }
      this.tbody.appendChild(this._row(idx, bank, enc));
    }
  }

  // ── Row factories ────────────────────────────────────────────────────────

  _bankDivider(bank) {
    const tr = document.createElement("tr");
    tr.className = "bank-divider";
    const td = document.createElement("td");
    td.colSpan = ENCODER_COLUMNS.length;
    td.textContent = `Bank ${bank}`;
    tr.appendChild(td);
    return tr;
  }

  _headerRow() {
    const tr = document.createElement("tr");
    tr.className = "bank-header";
    for (const col of ENCODER_COLUMNS) {
      const th = document.createElement("th");
      th.textContent = col.label;
      th.title = col.title;
      tr.appendChild(th);
    }
    return tr;
  }

  _row(idx, bank, enc) {
    const tr = document.createElement("tr");
    if ((idx % 16) % 2 === 1) tr.classList.add("alt");

    // Idx
    const tdIdx = document.createElement("td");
    tdIdx.className = "idx";
    tdIdx.textContent = `B${bank} E${String(enc).padStart(2, "0")}`;
    tr.appendChild(tdIdx);

    tr.appendChild(this._cellNum(idx, "encoder_midi_channel", 1, 16));
    tr.appendChild(this._cellNum(idx, "encoder_midi_number", 0, 127));
    tr.appendChild(this._cellEnum(idx, "encoder_midi_type", ENC_MIDI_TYPES, 1));
    tr.appendChild(this._cellEnum(idx, "movement", MOVEMENT_TYPES, 0));
    tr.appendChild(this._cellEnum(idx, "indicator_display_type", INDICATOR_TYPES, 2));
    tr.appendChild(this._cellColor(idx, "active_color", false));
    tr.appendChild(this._cellColor(idx, "inactive_color", false));
    tr.appendChild(this._cellColor(idx, "detent_color", true));
    tr.appendChild(this._cellBool(idx, "has_detent"));
    tr.appendChild(this._cellEnum(idx, "switch_action_type", ENC_SW_ACTIONS, 0));
    tr.appendChild(this._cellNum(idx, "switch_midi_channel", 1, 16));
    tr.appendChild(this._cellNum(idx, "switch_midi_number", 0, 127));
    tr.appendChild(this._cellNum(idx, "encoder_shift_midi_channel", 1, 16));
    tr.appendChild(this._cellBool(idx, "is_super_knob"));

    return tr;
  }

  // ── Cell primitives ──────────────────────────────────────────────────────

  _wrapCell(idx, name, el) {
    if (this.state.isEncoderModified(idx, name)) el.classList?.add("modified");
    this._attachBankCopy(el, idx, name);
    const td = document.createElement("td");
    td.appendChild(el);
    return td;
  }

  _cellNum(idx, name, min, max) {
    const input = document.createElement("input");
    input.type = "number";
    input.min = min;
    input.max = max;
    input.value = this.state.getEncoder(idx, name) ?? min;
    input.onchange = () => {
      let v = parseInt(input.value, 10);
      if (isNaN(v)) v = min;
      v = Math.max(min, Math.min(max, v));
      this.state.setEncoder(idx, name, v);
      this.render();
    };
    return this._wrapCell(idx, name, input);
  }

  _cellEnum(idx, name, opts, fallback) {
    const sel = document.createElement("select");
    opts.forEach((t, i) => {
      const o = document.createElement("option");
      o.value = i;
      o.textContent = t;
      sel.appendChild(o);
    });
    sel.value = this.state.getEncoder(idx, name) ?? fallback;
    sel.onchange = () => {
      this.state.setEncoder(idx, name, parseInt(sel.value, 10));
      this.render();
    };
    return this._wrapCell(idx, name, sel);
  }

  _cellBool(idx, name) {
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!this.state.getEncoder(idx, name);
    cb.onchange = () => {
      this.state.setEncoder(idx, name, cb.checked ? 1 : 0);
      this.render();
    };
    return this._wrapCell(idx, name, cb);
  }

  _cellColor(idx, name, isDetent) {
    const td = document.createElement("td");
    const wrap = document.createElement("span");
    wrap.className = "color-cell";
    const val = this.state.getEncoder(idx, name) ?? 0;
    const isMod = this.state.isEncoderModified(idx, name);
    const colorFn = isDetent ? detentColorForIndex : colorForIndex;

    const swatch = document.createElement("span");
    swatch.className = "color-swatch" + (isMod ? " modified" : "");
    swatch.style.background = colorFn(val);
    swatch.title = "Click to pick color";
    swatch.addEventListener("mousedown", (e) => {
      if (e.button === 1) return; // let middle-click bank-copy fall through
      e.preventDefault();
      e.stopPropagation();
      this.picker.open(swatch, val, isDetent, (v) => {
        this.state.setEncoder(idx, name, v);
        this.render();
      });
    });
    this._attachBankCopy(swatch, idx, name);

    const input = document.createElement("input");
    input.type = "number";
    input.min = 0;
    input.max = 127;
    input.value = val;
    if (isMod) input.classList.add("modified");
    input.onchange = () => {
      let v = parseInt(input.value, 10);
      if (isNaN(v)) v = 0;
      v = Math.max(0, Math.min(127, v));
      this.state.setEncoder(idx, name, v);
      this.render();
    };

    wrap.appendChild(swatch);
    wrap.appendChild(input);
    td.appendChild(wrap);
    return td;
  }

  _attachBankCopy(el, idx, name) {
    el.addEventListener("mousedown", (e) => {
      if (e.button !== 1) return;
      e.preventDefault(); // suppress autoscroll
      this.state.bankCopy(idx, name);
      this.render();
    });
  }
}
