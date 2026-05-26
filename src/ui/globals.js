// Globals panel — renders the GLOBAL_FIELDS grid from constants.js.

import { GLOBAL_FIELDS } from "../constants.js";

export class GlobalsPanel {
  constructor(gridEl, state) {
    this.grid = gridEl;
    this.state = state;
  }

  render() {
    this.grid.innerHTML = "";
    for (const f of GLOBAL_FIELDS) {
      this.grid.appendChild(this._field(f));
    }
  }

  _field(f) {
    const div = document.createElement("div");
    div.className = "field";
    if (f.title) div.title = f.title;

    const lbl = document.createElement("label");
    lbl.textContent = f.label;
    div.appendChild(lbl);

    const val = this.state.getGlobal(f.name);
    const modified = this.state.isGlobalModified(f.name);

    let input;
    if (f.type === "bool") {
      input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !!val;
      if (modified) lbl.classList.add("modified-cb");
      input.onchange = () => {
        this.state.setGlobal(f.name, input.checked ? 1 : 0);
        this.render();
      };
    } else if (f.type === "select") {
      input = document.createElement("select");
      for (let i = 0; i < f.opts.length; i++) {
        const o = document.createElement("option");
        o.value = i;
        o.textContent = f.opts[i];
        input.appendChild(o);
      }
      input.value = val ?? 0;
      if (modified) input.classList.add("modified");
      input.onchange = () => {
        this.state.setGlobal(f.name, parseInt(input.value, 10));
        this.render();
      };
    } else {
      input = document.createElement("input");
      input.type = "number";
      input.min = f.min;
      input.max = f.max;
      input.value = val ?? 0;
      input.style.width = "80px";
      if (modified) input.classList.add("modified");
      input.onchange = () => {
        let v = parseInt(input.value, 10);
        if (isNaN(v)) v = f.min;
        v = Math.max(f.min, Math.min(f.max, v));
        this.state.setGlobal(f.name, v);
        this.render();
      };
    }
    div.appendChild(input);
    return div;
  }
}
