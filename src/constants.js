// SysEx-level protocol constants and UI enumerations for the Midi Fighter
// Twister. See PROTOCOL.md for the wire-level details these mirror.

export const MFR = [0x00, 0x01, 0x79];
export const CMD = {
  PUSH_CONF: 0x01,
  PULL_CONF: 0x02,
  SYSTEM: 0x03,
  BULK_XFER: 0x04,
};
export const DEVICE_NAME_MATCH = "Midi Fighter Twister";
export const PART_MAX = 24;

// prettier-ignore
export const G_TAG = {
  midi_channel:     0,
  side_is_banked:   1,
  side_sw_1:        2,
  side_sw_2:        3,
  side_sw_3:        4,
  side_sw_4:        5,
  side_sw_5:        6,
  side_sw_6:        7,
  super_knob_start: 8,
  super_knob_end:   9,
  rgb_brightness:  31,
  ind_brightness:  32,
};

// prettier-ignore
export const E_TAG = {
  has_detent:                 10,
  movement:                   11,
  switch_action_type:         12,
  switch_midi_channel:        13,
  switch_midi_number:         14,
  switch_midi_type:           15,  // deprecated, always 0
  encoder_midi_channel:       16,
  encoder_midi_number:        17,
  encoder_midi_type:          18,
  active_color:               19,
  inactive_color:             20,
  detent_color:               21,
  indicator_display_type:     22,
  is_super_knob:              23,
  encoder_shift_midi_channel: 24,
};

export const G_TAG_INV = Object.fromEntries(Object.entries(G_TAG).map(([k, v]) => [v, k]));
export const E_TAG_INV = Object.fromEntries(Object.entries(E_TAG).map(([k, v]) => [v, k]));
export const ALL_TAG_INV = { ...G_TAG_INV, ...E_TAG_INV };

export const SIDE_SW_ACTIONS = [
  "CC Hold",
  "CC Toggle",
  "Note Hold",
  "Note Toggle",
  "Shift Page A",
  "Shift Page B",
  "Bank Up",
  "Bank Down",
  "Bank 1",
  "Bank 2",
  "Bank 3",
  "Bank 4",
  "Cycle Banks",
];

export const ENC_SW_ACTIONS = [
  "CC Hold",
  "CC Toggle",
  "Note Hold",
  "Note Toggle",
  "Reset Value",
  "Fine Adjust",
  "Shift Hold",
  "Shift Toggle",
];

export const MOVEMENT_TYPES = ["Direct (Hi-Res)", "Responsive", "Velocity"];
export const ENC_MIDI_TYPES = ["Note", "CC", "Rel CC (3F/41)"];
export const INDICATOR_TYPES = ["Dot", "Bar", "Blended Bar"];

// Column metadata for the encoder table. The order here is the on-screen order.
// prettier-ignore
export const ENCODER_COLUMNS = [
  { label: "Idx",       title: "Bank and encoder position within the bank (B = bank, E = encoder 1-16)" },
  { label: "Enc Ch",    title: "MIDI channel for encoder rotation output (1-16); replaced by Shift Ch while shift is active on this encoder" },
  { label: "Enc #",     title: "MIDI note or CC number sent by encoder rotation (0-127); when Super Knob is enabled a second CC is also sent on number+64 with the super-knob scaled value" },
  { label: "Enc Type",  title: "Note: sends Note On with velocity = encoder value (0-127); CC: sends absolute CC value (0-127); Rel CC: sends 65 (CW) or 63 (CCW) in bin-offset format" },
  { label: "Movement",  title: "Direct: 1 encoder tick = 1 CC step; Responsive: ~1.8 CC steps per tick (270 degrees covers full 0-127 range); Velocity: step size scales from 0.25x to 2.55x based on turn speed" },
  { label: "Indicator", title: "Dot: single LED at value position; Bar: filled arc from min to value; Blended Bar: smooth sub-LED interpolation" },
  { label: "Active",    title: "RGB LED color when encoder value is non-zero (0 = off, 1-127 = color palette index; see color swatch)" },
  { label: "Inactive",  title: "RGB LED color when encoder value is zero (0 = off, 1-127 = color palette index; see color swatch)" },
  { label: "Detent C",  title: "Color of the center-detent tick mark on the LED ring (0 = red, 127 = blue, linear blend)" },
  { label: "Detent",    title: "Virtual center-detent: the value sticks at 63 (12 o'clock) and resists moving away; requires ~8 extra ticks to exit; encoder also starts at center on load" },
  { label: "Sw Action", title: "CC/Note Hold: sends 127 while pressed, 0 on release; Toggle: latches between 0 and 127 on each press; Reset Value: resets encoder to center (or 0 if no detent) and sends switch CC; Fine Adjust: hold to slow encoder to 1/4 step per tick; Shift Hold/Toggle: while active, encoder outputs on Shift Ch instead of Enc Ch" },
  { label: "Sw Ch",     title: "MIDI channel for the switch output (1-16)" },
  { label: "Sw #",      title: "MIDI note or CC number sent by the switch (0-127)" },
  { label: "Shift Ch",  title: "MIDI channel used for encoder output while this encoder's switch is held (Shift Hold) or toggled on (Shift Toggle); only applies when Sw Action is Shift Hold or Shift Toggle" },
  { label: "Super",     title: "Also sends a secondary CC on number+64 whose value is the encoder position within [Super Knob Start, Super Knob End] mapped to 0-127" },
];

// Globals panel field metadata.
// prettier-ignore
export const GLOBAL_FIELDS = [
  { name: "midi_channel",     label: "System MIDI Channel",   type: "num", min: 1, max: 16,
    title: "MIDI channel used for bank-select messages and side-button output (1–16). Default: 4. Per-encoder channels are configured separately in the encoder table." },
  { name: "rgb_brightness",   label: "RGB Brightness",        type: "num", min: 0, max: 127,
    title: "Global brightness for the large color LEDs at the 6 o'clock position of each encoder (0 = off, 127 = maximum)." },
  { name: "ind_brightness",   label: "Indicator Brightness",  type: "num", min: 0, max: 127,
    title: "Global brightness of the 11-segment white LED ring around each encoder (0 = off, 127 = maximum)." },
  { name: "super_knob_start", label: "Super Knob Start",      type: "num", min: 0, max: 127,
    title: "Lower bound for the Super Knob secondary output. Any encoder with Super Knob enabled sends an additional CC on number+64 whose value maps its position into [start, end] → 0–127." },
  { name: "super_knob_end",   label: "Super Knob End",        type: "num", min: 0, max: 127,
    title: "Upper bound for the Super Knob secondary output. Should be ≥ Super Knob Start. Default: 127." },
  { name: "side_is_banked",   label: "Side Buttons Banked",   type: "bool",
    title: "When ON, side-button MIDI CC numbers shift with the active bank (Bank 1 → CCs 8–13, Bank 2 → 14–19, Bank 3 → 20–25, Bank 4 → 26–31). When OFF, side buttons always send Bank 1 CC numbers." },
  { name: "side_sw_1", label: "Side Button 1 · Left Top",     type: "select", opts: SIDE_SW_ACTIONS,
    title: "Function assigned to the top button on the left side of the device." },
  { name: "side_sw_2", label: "Side Button 2 · Left Mid",     type: "select", opts: SIDE_SW_ACTIONS,
    title: "Function assigned to the middle button on the left side of the device." },
  { name: "side_sw_3", label: "Side Button 3 · Left Bottom",  type: "select", opts: SIDE_SW_ACTIONS,
    title: "Function assigned to the bottom button on the left side of the device." },
  { name: "side_sw_4", label: "Side Button 4 · Right Top",    type: "select", opts: SIDE_SW_ACTIONS,
    title: "Function assigned to the top button on the right side of the device." },
  { name: "side_sw_5", label: "Side Button 5 · Right Mid",    type: "select", opts: SIDE_SW_ACTIONS,
    title: "Function assigned to the middle button on the right side of the device." },
  { name: "side_sw_6", label: "Side Button 6 · Right Bottom", type: "select", opts: SIDE_SW_ACTIONS,
    title: "Function assigned to the bottom button on the right side of the device." },
];
