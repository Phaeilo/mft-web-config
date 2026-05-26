// Live MIDI monitor — one "chip" per (channel, type, number) tuple.
// Chips sort themselves into a stable order so the layout doesn't reflow on
// every message; the chip flashes its border for a moment when it updates.

export class MidiMonitor {
  constructor(wrapEl) {
    this.wrap = wrapEl;
    this.data = new Map(); // key → { sortKey, el }
  }

  update(ch, type, num, val) {
    const key = `${ch}-${type}-${num}`;
    if (this.data.has(key)) {
      const { el } = this.data.get(key);
      el.querySelector(".mc-val").textContent = String(val).padStart(3);
      this._flash(el);
      return;
    }
    const sortKey = this._sortKey(ch, type, num);
    const el = document.createElement("span");
    el.className = "monitor-chip";
    el.dataset.sortKey = sortKey;

    const lbl = document.createElement("span");
    lbl.className = "mc-label";
    lbl.textContent = `Ch${String(ch).padStart(2)} ${type.padEnd(4)} ${String(num).padStart(3, "0")}`;

    const valEl = document.createElement("span");
    valEl.className = "mc-val";
    valEl.textContent = String(val).padStart(3);

    el.appendChild(lbl);
    el.appendChild(valEl);

    let inserted = false;
    for (const child of this.wrap.children) {
      if (parseInt(child.dataset.sortKey) > sortKey) {
        this.wrap.insertBefore(el, child);
        inserted = true;
        break;
      }
    }
    if (!inserted) this.wrap.appendChild(el);
    this.data.set(key, { sortKey, el });
    this._flash(el);
  }

  clear() {
    this.data.clear();
    while (this.wrap.firstChild) this.wrap.removeChild(this.wrap.firstChild);
  }

  _sortKey(ch, type, num) {
    return ch * 10000 + (type === "CC" ? 0 : 5000) + num;
  }

  // Two RAFs so the class actually toggles off; transition handles the fade.
  _flash(el) {
    el.classList.add("active");
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("active")));
  }
}
