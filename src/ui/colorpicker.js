// Pop-up color picker for the encoder color cells.
//
// Anchored relative to the swatch that opened it. A full-viewport backdrop
// closes the popup on outside-click. Caller supplies an onPick callback that
// receives the chosen palette index.

import {
  NAMED_COLORS,
  NAMED_DETENT_COLORS,
  colorForIndex,
  detentColorForIndex,
} from "../colors.js";

export class ColorPicker {
  constructor(popupEl, backdropEl) {
    this.popup = popupEl;
    this.backdrop = backdropEl;
    this.backdrop.addEventListener("mousedown", (e) => {
      e.preventDefault();
      this.close();
    });
  }

  open(swatchEl, currentVal, isDetent, onPick) {
    this.popup.innerHTML = "";
    const colorFn = isDetent ? detentColorForIndex : colorForIndex;
    const entries = isDetent ? NAMED_DETENT_COLORS : NAMED_COLORS;
    for (const entry of entries) {
      const sw = document.createElement("span");
      sw.className = "cp-sw" + (entry.val === currentVal ? " selected" : "");
      sw.style.background = colorFn(entry.val);
      sw.title = `${entry.name} (${entry.val})`;
      sw.addEventListener("mousedown", (e) => {
        e.preventDefault();
        this.close();
        onPick(entry.val);
      });
      this.popup.appendChild(sw);
    }
    this.popup.style.display = "flex";
    this.backdrop.style.display = "block";
    const rect = swatchEl.getBoundingClientRect();
    this.popup.style.left = rect.left + window.scrollX + "px";
    this.popup.style.top = rect.bottom + window.scrollY + 4 + "px";
  }

  close() {
    this.popup.style.display = "none";
    this.backdrop.style.display = "none";
  }
}
