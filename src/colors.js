// Color palette for the MFT's RGB segment. The firmware's actual table is
// non-uniform (the blue→cyan region uses roughly half the step size of the
// rest of the wheel), so a flat formula skews badly. Anchors below were
// hand-calibrated on real hardware; we piecewise-linear interpolate hue
// between them and let saturation/lightness stay full.

// prettier-ignore
const HUE_ANCHORS = [
  // [mft_value, hue_degrees]
  [1,   240],  // blue
  [32,  180],  // cyan
  [50,  120],  // green
  [66,   60],  // yellow
  [71,   30],  // orange
  [85,    0],  // red
  [92,  340],  // pink
  [107, 300],  // magenta
  [111, 285],  // violet
  [127, 240],  // wraps back to blue
];

export function colorForIndex(i) {
  if (i <= 0) return "#000";
  if (i > 127) i = 127;
  let lo = HUE_ANCHORS[0];
  let hi = HUE_ANCHORS[HUE_ANCHORS.length - 1];
  for (let k = 0; k < HUE_ANCHORS.length - 1; k++) {
    if (HUE_ANCHORS[k][0] <= i && i <= HUE_ANCHORS[k + 1][0]) {
      lo = HUE_ANCHORS[k];
      hi = HUE_ANCHORS[k + 1];
      break;
    }
  }
  const t = (i - lo[0]) / (hi[0] - lo[0]);
  let dh = hi[1] - lo[1];
  if (dh > 180) dh -= 360; // take the short way around the wheel
  if (dh < -180) dh += 360;
  const h = (lo[1] + t * dh + 360) % 360;
  return `hsl(${h.toFixed(1)}, 100%, 50%)`;
}

// 0 = red (hue 0°), 63 = magenta (hue 300°), 127 = blue (hue 240°).
// Rotate hue backwards from 0° through 300° to 240° so midpoint is vivid magenta.
export function detentColorForIndex(i) {
  const t = Math.max(0, Math.min(127, i)) / 127;
  const h = (360 - t * 120) % 360;
  return `hsl(${h.toFixed(1)}, 100%, 50%)`;
}

// prettier-ignore
export const NAMED_COLORS = [
  { val: 0,   name: "Off"     },
  { val: 1,   name: "Blue"    },
  { val: 32,  name: "Cyan"    },
  { val: 50,  name: "Green"   },
  { val: 66,  name: "Yellow"  },
  { val: 71,  name: "Orange"  },
  { val: 85,  name: "Red"     },
  { val: 92,  name: "Pink"    },
  { val: 107, name: "Magenta" },
  { val: 111, name: "Violet"  },
];

// prettier-ignore
export const NAMED_DETENT_COLORS = [
  { val: 0,   name: "Red"     },
  { val: 32,  name: "Pink"    },
  { val: 63,  name: "Magenta" },
  { val: 96,  name: "Violet"  },
  { val: 127, name: "Blue"    },
];
