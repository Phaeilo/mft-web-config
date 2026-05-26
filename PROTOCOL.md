# Midi Fighter Twister — Wire Protocol & File Format

A reference for the SysEx configuration protocol and the `.mfs` settings file
format used by the DJ Tech Tools **Midi Fighter Twister** (MFT).

Compiled from the open-source firmware (authoritative), the user guide
(2020 edition), and cross-checking against several `.mfs` exports from the
official Windows utility (versions 1.1 → 2.1.2). Where firmware and other
sources disagree, **firmware wins**.

---

## 1. Device identification (USB)

Standard USB MIDI class device. SysEx travels over the MIDI streaming endpoints
— no vendor-specific endpoints or WebUSB are required for configuration.

| Field          | Value                                                 |
| -------------- | ----------------------------------------------------- |
| USB Vendor ID  | `0x2580` (DJ Tech Tools)                              |
| USB Product ID | `0x0007` (default), alt. `0x1007`, `0x2007`, `0x3007` |
| USB class      | Audio / MIDI Streaming                                |
| Endpoints      | OUT EP1, IN EP2, 64 B packets                         |
| Product string | `"Midi Fighter Twister"` (discover by substring)      |

Bootloader/firmware updates use one of the alternate PIDs (see §8).

### MIDI manufacturer ID

3-byte extended MIDI Manufacturer ID for DJ Tech Tools, used in every
configuration SysEx:

```
0x00 0x01 0x79
```

---

## 2. Runtime MIDI channels & message map

The MFT firmware reserves **fixed MIDI channels by role**. (Per-encoder
messages can be remapped individually, but the _defaults_ and the channels
the firmware listens on for global functions are fixed.)

Channels are **0-indexed on the wire** (status byte). The user guide and
utility display them as 1–16.

| Ch (0-idx) | Role                                                       | Direction     |
| ---------: | ---------------------------------------------------------- | ------------- |
|          0 | Rotary encoder value (CC, Note, or relative CC)            | host ↔ device |
|          1 | Encoder push-switch & RGB color override                   | host ↔ device |
|          2 | Encoder switch animation / brightness                      | host → device |
|          3 | System channel — bank select notes/CCs, side-button output | host ↔ device |
|          4 | Shift encoder values & shifted LED ring                    | host ↔ device |
|          5 | Encoder LED ring (indicator) animation / brightness        | host → device |
|          7 | Sequencer                                                  | both          |

Notes:

- Channel 3 ("system channel") is the _default_; it is stored in EEPROM and
  can be relocated (`midi_system_channel`, EEPROM addr `0x01`).
- The PDF user guide refers to the System channel as Ch.4 (1-indexed) — same
  thing.
- For each encoder, the per-encoder MIDI channels (`encoder_midi_channel`,
  `switch_midi_channel`, `encoder_shift_midi_channel`) override the defaults
  above.

### 2.1 Encoder rotation messages

Default: Ch 0, CC `encoder_index` (0–63), value 0–127.

Three movement modes:

| Movement                       | Wire behavior                                                      |
| ------------------------------ | ------------------------------------------------------------------ |
| `DIRECT` (0)                   | Absolute CC value 0–127, 100 internal ticks/CC, highest resolution |
| `EMULATION` ("Responsive") (1) | Absolute CC value 0–127, 270° → full range                         |
| `VELOCITY_SENSITIVE_ENC` (2)   | Absolute, sensitivity scales with spin speed                       |

If `encoder_midi_type = SEND_REL_ENC` (0x02), the encoder instead sends
**relative** CC:

- `65` (`0x41`) per CW tick
- `63` (`0x3F`) per CCW tick
- For fast/very-fast spins: `66`/`67` CW, `62`/`61` CCW (not all firmware
  revisions emit the multi-speed variants)

### 2.2 Encoder switch messages

Default: Ch 1, CC `encoder_index` (0–63).

- `CC_HOLD`: 127 on press, 0 on release
- `CC_TOGGLE`: alternates 127 / 0 each press
- `NOTE_HOLD`: NoteOn vel 127 on press, NoteOff on release; note number =
  encoder index
- `NOTE_TOGGLE`: NoteOn / NoteOff alternating
- `ENC_RESET_VALUE`: resets encoder to 0 (or 63 if detent enabled). Also still
  emits a CC.
- `ENC_FINE_ADJUST`: while held, reduces encoder sensitivity (no own MIDI
  emission)
- `ENC_SHIFT_HOLD` / `ENC_SHIFT_TOGGLE`: switches the encoder to its "shifted"
  partner on Ch 4 (default)

### 2.3 Bank change

Switching banks (1-of-4) can be done from either side:

- **Device → host**: when the active bank changes, the device emits on the
  System channel a CC `bank_index` (0..3) with value 127, preceded by the
  _previous_ bank's CC at value 0. (Firmware also listens for NoteOn on the
  system channel — sending a NoteOn for note `0..3` velocity 127 also forces
  a bank change.)
- **Host → device**: send the same Ch3 CC `0..3` value 127 to force a bank
  change.

### 2.4 Setting LED / animation state (host → device)

For encoder index `e` (0–63):

| Target                               | Channel | Number | Value                           |
| ------------------------------------ | ------: | ------ | ------------------------------- |
| Override RGB color                   |       1 | `e`    | 0..127 (see color palette §6)   |
| Set indicator (ring) value           |       0 | `e`    | 0..127                          |
| Set RGB animation / brightness       |       2 | `e`    | 0..127 (see Animation Table §7) |
| Set indicator animation / brightness |       5 | `e`    | 0..127 (see Animation Table §7) |
| Toggle/state feedback for switch     |       1 | `e`    | 0 (off) or 127 (on)             |

When `is_super_knob` is enabled, sending a value to the primary CC also
drives a secondary CC over the range `[global_super_knob_start,
global_super_knob_end]`.

### 2.5 Identify request

Standard _Universal Non-Realtime Identity Request_ works:

```
F0 7E <ch|7F> 06 01 F7
```

Response:

```
F0 7E 7F 06 02
   00 01 79                     ; manufacturer ID
   05 00                        ; device family (LSB first) = 0x0005
   01 00                        ; device model  (LSB first) = 0x0001
   <yr_msb> <yr_lsb&7F>         ; firmware version year (BCD-ish, e.g. 0x20 0x23)
   <month>                      ; firmware version month
   <day>                        ; firmware version day
F7
```

Note: Serial number is intentionally omitted by current firmware (the
firmware comment notes it caused invalid SysEx bytes).

---

## 3. SysEx wire format

All configuration travels over standard USB-MIDI SysEx packets (CIN
`0x4`/`0x5`/`0x6`/`0x7` framing — any sane SysEx-capable library handles
this; Web MIDI's `MIDIOutput.send()` does it for you).

### 3.1 Envelope

Every DJTT message is framed as:

```
F0  00 01 79  <CMD>  <payload...>  F7
```

- `00 01 79` — DJTT manufacturer ID
- `<CMD>` — one byte (see §3.2)
- Inner payload bytes are all **7-bit** (high bit must be clear) — a hard
  MIDI rule.
- Hardware SysEx buffer is 127 bytes. Bulk-transfer messages must stay well
  under that.

### 3.2 Commands

```c
#define SYSEX_COMMAND_PUSH_CONF    0x01  // host → device: write global settings
#define SYSEX_COMMAND_PULL_CONF    0x02  // bidirectional: request / response of globals
#define SYSEX_COMMAND_SYSTEM       0x03  // host → device: factory reset / bootloader
#define SYSEX_COMMAND_BULK_XFER    0x04  // bidirectional: per-encoder config
```

Command IDs `0x05`–`0x08` are reserved (the firmware has 8 handler slots).

After processing a push or system reset the firmware automatically echoes a
`PULL_CONF` response (see §4.1). The official utility relies on this to
refresh its UI.

---

## 4. Configuration messages

### 4.1 Global settings — `PUSH_CONF` (0x01) & `PULL_CONF` (0x02)

Global settings use a **tag–value table**. The payload is a sequence of
`(tag, value)` byte pairs. Tags 10–30 are reserved for encoder transfer and
**must not** be sent in a global push.

```
PUSH (host → device):
  F0 00 01 79 01  <tag> <val> <tag> <val> ...  F7

PULL request (host → device):
  F0 00 01 79 02 00  F7              ; "0x00 = request"

PULL response (device → host, also sent automatically after PUSH/factory reset):
  F0 00 01 79 02 01  <tag> <val> ...  F7   ; "0x01 = response"
```

> **Firmware quirk — read this.** `PUSH_CONF` rewrites **all** global fields
> from the message. Any tag NOT included in the payload gets written to
> EEPROM as **zero** (the firmware uses a zero-initialised local struct and
> decodes the (tag,val) pairs into it, then unconditionally writes every
> field to EEPROM). Always send the full global table.
>
> **Firmware quirk — read this too.** `PUSH_CONF` is the _only_ command
> that calls `refresh_display()` in the firmware. `BULK_XFER` push calls
> `display_disable()` and never re-enables it. After any sequence of
> encoder pushes you **must** send a `PUSH_CONF` (full globals, current
> values) to restore the LED display — otherwise the device's LEDs stay
> dark until power-cycle, even though MIDI still works.

Global tags (firmware names → byte map):

| Tag | Field                           | Range             | Notes                                          |
| --: | ------------------------------- | ----------------- | ---------------------------------------------- |
|   0 | System MIDI channel             | 1..16 (1-indexed) | Stored as `value−1` on device                  |
|   1 | Side buttons are banked         | 0/1               | If 1, side-button MIDI numbers change per bank |
|   2 | Side switch 1 (LH top) function | 0..12             | see §5.1                                       |
|   3 | Side switch 2 (LH mid) function | 0..12             |                                                |
|   4 | Side switch 3 (LH bot) function | 0..12             |                                                |
|   5 | Side switch 4 (RH top) function | 0..12             |                                                |
|   6 | Side switch 5 (RH mid) function | 0..12             |                                                |
|   7 | Side switch 6 (RH bot) function | 0..12             |                                                |
|   8 | Super-knob start value          | 0..127            | Default 63                                     |
|   9 | Super-knob end value            | 0..127            | Default 127                                    |
|  31 | Global RGB brightness           | 0..127            | Default 127                                    |
|  32 | Global indicator brightness     | 0..127            | Default 127                                    |

> Tags 10–30 are skipped intentionally. From a firmware comment: _"Because
> the utility does not differ between the tags for global and encoder
> settings, the first 10 tags are global, then 11–29 are reserved for
> encoder. 30+ is global again."_

A response with 0 length is valid (means "no data" for an out-of-range
request).

### 4.2 Per-encoder settings — `BULK_XFER` (0x04)

`BULK_XFER` is a generic multi-part transfer protocol. For the Twister, only
encoder configurations are implemented. There are 64 virtual encoders
(4 banks × 16):

- **SysEx tag = `(bank * 16) + encoder_in_bank + 1`** (1-indexed; tag 0 is
  reserved). So Bank 1 / Enc 1 = tag 1, Bank 4 / Enc 16 = tag 64.

#### Push (host → device): write encoder config

```
F0 00 01 79 04
   00              ; sub-command: 0 = push
   <tag>           ; encoder tag (1..64)
   <part>          ; 1-based part index (use 1 for single-part)
   <total_parts>   ; total parts (use 1)
   <size>          ; bytes of payload that follow (≤ 24)
   <tag1> <val1> <tag2> <val2> ...    ; (tag, value) pairs, see table below
F7
```

- Part 0 is invalid. Single-part messages set `part=1, total=1`.
- `size` must equal the number of payload bytes (and ≤ 24).
- Only fields you include get written. Omitted fields keep their old value
  (because the firmware initializes its decode buffer with `0x80` = "no
  data" sentinel before merging).
- After receiving a push, the firmware saves to EEPROM and disables the
  display until all pushes finish (i.e. push all 64 encoders fairly
  back-to-back if doing a full upload, and finish with `PUSH_CONF`).

#### Pull request (host → device)

```
F0 00 01 79 04 01 <tag> F7
```

#### Pull response (device → host)

Same shape as push but with sub-command `0x00` ("push"). Device may split
the response into multiple parts of ≤ 24 bytes each; reassemble by
`(tag, part, total)`.

#### Encoder setting tag map

| Tag | Field                        | Type / range | Default           | Notes                                                                   |
| --: | ---------------------------- | ------------ | ----------------- | ----------------------------------------------------------------------- |
|  10 | `has_detent`                 | 0 / 1        | 0                 | Center-detent behaviour; LED starts from middle, color flips at MIDI 64 |
|  11 | `movement`                   | 0..2         | 0 (`DIRECT`)      | `0=Direct/High-Res`, `1=Responsive/Emulation`, `2=Velocity`             |
|  12 | `switch_action_type`         | 0..7         | 0 (`CC_HOLD`)     | See §5.2                                                                |
|  13 | `switch_midi_channel`        | 1..16        | 2                 | Stored as `value−1` on device                                           |
|  14 | `switch_midi_number`         | 0..127       | encoder index     | CC number or note pitch                                                 |
|  15 | `switch_midi_type`           | 0            | 0                 | **Deprecated** — utility sends 0                                        |
|  16 | `encoder_midi_channel`       | 1..16        | 1                 | Stored as `value−1`                                                     |
|  17 | `encoder_midi_number`        | 0..127       | encoder index     |                                                                         |
|  18 | `encoder_midi_type`          | 0..5         | 1 (`SEND_CC`)     | See enum below                                                          |
|  19 | `active_color`               | 0..127       | per-bank default  | See color palette §6                                                    |
|  20 | `inactive_color`             | 0..127       | per-bank default  |                                                                         |
|  21 | `detent_color`               | 0..127       | 63 (mid pink)     | 0=red, 127=blue, blended in between                                     |
|  22 | `indicator_display_type`     | 0..3         | 2 (`BLENDED_BAR`) | `0=DOT`, `1=BAR`, `2=BLENDED_BAR`, `3=BLENDED_DOT` (non-functional)     |
|  23 | `is_super_knob`              | 0 / 1        | 0                 | When on, encoder also emits secondary CC over the super-knob range      |
|  24 | `encoder_shift_midi_channel` | 1..16        | 5                 | Channel used for shifted output                                         |

##### `encoder_midi_type` enum

```c
SEND_NOTE                       = 0   // value-as-velocity Note On
SEND_CC                         = 1   // standard CC
SEND_REL_ENC                    = 2   // relative CC (63=down, 65=up; ±2/±3 for fast spins)
SEND_NOTE_OFF                   = 3   // (feedback only)
SEND_SWITCH_VEL_CONTROL         = 3   // alt. interpretation for encoders
SEND_REL_ENC_MOUSE_EMU_DRAG     = 4   // requires DJTT helper app — not portable
SEND_REL_ENC_MOUSE_EMU_SCROLL   = 5   // ditto
```

For an independent (cross-platform) utility, treat 4/5 as "not implemented"
— they require the proprietary helper running on the host to do mouse
synthesis.

### 4.3 System commands — `SYSTEM` (0x03)

```
F0 00 01 79 03 <op> F7
```

| `<op>` | Action                                                                                                                                                          |
| -----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|      0 | No-op (firmware comment: "MF Twister has no menu mode")                                                                                                         |
|      1 | **Reboot into bootloader** (DFU). Device USB-disconnects for ~2 s, then re-enumerates as bootloader. Use the bootloader product ID variant for firmware upload. |
|      2 | **Factory reset.** Reinitialises EEPROM, plays a confirmation animation, then full reset. ~2 s USB disconnect.                                                  |

> Be very deliberate about op 1 and op 2 — they take the device offline.
> Always confirm with the user in the UI before sending.

---

## 5. Enumerated values

### 5.1 Side-switch action (`side_sw_action_t`)

| Val | Name               | Meaning                                                |
| --: | ------------------ | ------------------------------------------------------ |
|   0 | `CC_HOLD_SS`       | CC press=127, release=0                                |
|   1 | `CC_TOGGLE_SS`     | CC alternates 127/0                                    |
|   2 | `NOTE_HOLD_SS`     | NoteOn vel 127 / NoteOff                               |
|   3 | `NOTE_TOGGLE_SS`   | NoteOn/NoteOff alternating                             |
|   4 | `SHIFT_PAGE_1`     | Activates internal shift page A (encoder shifted MIDI) |
|   5 | `SHIFT_PAGE_2`     | Activates shift page B                                 |
|   6 | `GLOBAL_BANK_UP`   | Increments active bank                                 |
|   7 | `GLOBAL_BANK_DOWN` | Decrements active bank                                 |
|   8 | `GLOBAL_BANK_1`    | Jump to bank 1                                         |
|   9 | `GLOBAL_BANK_2`    | Jump to bank 2                                         |
|  10 | `GLOBAL_BANK_3`    | Jump to bank 3                                         |
|  11 | `GLOBAL_BANK_4`    | Jump to bank 4                                         |
|  12 | `CYCLE_BANK`       | Cycle 1→2→3→4→1…                                       |

### 5.2 Encoder switch action (`enc_sw_action_type_t`)

| Val | Name               | Meaning                                                        |
| --: | ------------------ | -------------------------------------------------------------- |
|   0 | `CC_HOLD`          | CC 127/0 on press/release                                      |
|   1 | `CC_TOGGLE`        | Toggling CC 127/0                                              |
|   2 | `NOTE_HOLD`        | NoteOn vel 127 / NoteOff                                       |
|   3 | `NOTE_TOGGLE`      | NoteOn/NoteOff toggling                                        |
|   4 | `ENC_RESET_VALUE`  | Press resets encoder to 0 (or 63 if detent); also emits the CC |
|   5 | `ENC_FINE_ADJUST`  | While held, encoder is fine-adjust (no extra MIDI)             |
|   6 | `ENC_SHIFT_HOLD`   | While held, encoder sends on `encoder_shift_midi_channel`      |
|   7 | `ENC_SHIFT_TOGGLE` | Press toggles between primary/shifted output                   |

### 5.3 Indicator display type

| Val | Name                        |
| --: | --------------------------- |
|   0 | `DOT`                       |
|   1 | `BAR`                       |
|   2 | `BLENDED_BAR` (default)     |
|   3 | `BLENDED_DOT` — see warning |

> **`BLENDED_DOT` is non-functional** in the open-source firmware. The
> blending branch for `BLENDED_DOT_DISPLAY` in `display_driver.c` is commented
> out, so it computes the same dot bit-mask as plain `DOT`. The only
> behavioural difference is that the "force brightness to 127" fixup is
> skipped — leaving the dot at the caller's (typically near-zero) brightness,
> so the dot is barely visible or invisible. Treat as a non-option; only the
> three other styles are usable. This utility deliberately omits it from the
> UI.

---

## 6. Color palette (RGB segment color)

Colors are a single 0–127 (or 0–126) byte hue, mapped through a HSL-derived
lookup table in the firmware's `colorMap.c`. Saturation & lightness are fixed
at full. Value 0 turns the LED off.

Landmark values, **hand-calibrated on real hardware**:

| Value | Color                     |
| ----: | ------------------------- |
|     0 | OFF                       |
|     1 | Pure Blue (hue 240°)      |
|    32 | Cyan (180°)               |
|    50 | Pure Green (120°)         |
|    66 | Yellow (60°)              |
|    71 | Orange (30°)              |
|    85 | Pure Red (0°)             |
|    92 | Pink (340°)               |
|   107 | Magenta (300°)            |
|   111 | Violet (285°)             |
|   127 | Wraps back to Blue (240°) |

The progression is _not_ uniform in hue — the blue→cyan region is roughly
twice as dense as the rest of the wheel. A flat `hue = 360°/126 × i` formula
skews predictions noticeably in the blues and greens.

For UI: use piecewise-linear interpolation between these anchors. See
[`src/colors.js`](src/colors.js) for a reference implementation. If you want
sub-degree accuracy the authoritative source is the firmware's
`colorMap7[128][3]` (BGR-ordered) — but note its active version is
precomputed from exponents at runtime, not the `#if 0`-guarded literal table.

### Detent color

A second LED below the ring. Value range 0..127, but interpolated red↔blue
only (0 = red, 127 = blue, midpoint = pink).

---

## 7. Animation values

When you write to Ch2 / Ch5 (RGB / indicator animation channel), the **value
byte** selects an animation state:

| Value | Effect                                                                          |
| ----- | ------------------------------------------------------------------------------- |
| 0     | None                                                                            |
| 1–8   | Strobe / "Gate" — toggle the current color at musical rates 8 beats → 1/16 beat |
| 9     | None                                                                            |
| 10–16 | Pulse at musical rates 8 beats → 1/8 beat                                       |
| 17–47 | Static brightness override, 0 (off) → 30 (max), in 31 steps                     |
| 48    | None                                                                            |
| 49–56 | Indicator Gate (toggle) at 8 beats → 1/16 beat                                  |
| 57–64 | Indicator Pulse at 8 beats → 1/16 beat                                          |
| 65–95 | Indicator brightness override, 0 → 30 in 31 steps                               |
| 127   | Rainbow cycle (every 4 beats)                                                   |

If a MIDI clock signal (`0xF8`) is being sent, beat-rate animations sync to
it; otherwise they free-run at 120 BPM.

Color & animation can be combined: set color first on Ch1, then animation on
Ch2.

---

## 8. Bootloader & firmware update

Firmware update is _out of scope_ for a normal configuration utility, but
for completeness:

- Send `SYSEX_COMMAND_SYSTEM` op `0x01` to drop into the bootloader.
- Device re-enumerates with one of the alternate PIDs (`0x1007`/`0x2007`/
  `0x3007`) and speaks Atmel DFU (it's an XMEGA — the open-source utility
  uses the standard XMEGA DFU flow).
- The MFT user guide warns against firmware updates through USB hubs.

**Recommendation:** do not implement firmware update in a configuration
utility. It's risky, replicable via the official Windows utility under Wine
if needed, and a wrong byte during DFU bricks the device until JTAG recovery.

---

## 9. Default factory layout (from PDF appendix)

Defaults the device ships with after factory reset:

- System channel: 4 (1-indexed) / 3 (0-indexed)
- Side buttons (left→right, top→bottom): CC Toggle, **Bank Down**, CC Toggle,
  CC Toggle, **Bank Up**, CC Toggle
- Side buttons follow bank: ON
- Super knob range: 63..127
- RGB / indicator brightness: 127 / 127
- All encoders: movement `DIRECT`, switch action `CC_HOLD`, encoder type
  `SEND_CC`, indicator `BLENDED_BAR`, no detent, not super-knob

### Default MIDI map (per bank)

| Bank | Encoder CCs (Ch 1, 0-idx) | Switch CCs/Notes (Ch 2, 0-idx) | Side button CCs (Ch 4, 0-idx) |
| ---: | ------------------------- | ------------------------------ | ----------------------------- |
|    1 | 0–15                      | 0–15                           | 8–13                          |
|    2 | 16–31                     | 16–31                          | 14–19                         |
|    3 | 32–47                     | 32–47                          | 20–25                         |
|    4 | 48–63                     | 48–63                          | 26–31                         |

Side-button bank-shifting can be disabled (Global tag 1 = 0), in which case
the side buttons keep Bank 1's CCs in every bank.

---

## 10. Configuration file format (`.mfs`)

The official DJTT _Midi Fighter Utility_ (Windows, Qt-based) saves and loads
device settings via **MF Settings Files** with extension `.mfs`. The format
is **custom binary** (no XML, no JSON, no Qt `QDataStream` framing) — a
transcript of the SysEx wire protocol from §4 with big-endian length
prefixes added.

Verified against 8 real-world `.mfs` exports spanning Midi Fighter Twister
utility versions 1.1 (2014) through 2.1.2 (2018), plus one MF 3D file (2012).

### 10.1 Outer container (device-agnostic)

```
file := head_block element_block × K

head_block :=
    u16_be   N                ; length of header payload
    u8[N]    payload          ; device-specific (see §10.2 for Twister)

element_block :=                ; K of these, K is device-specific
    u16_be   sysex_tag        ; element id (Twister: 1..64; MF 3D: 1..2)
    u8       version          ; only 0x01 observed in the wild
    u16_be   M                ; length of element payload
    u8[M]    payload          ; device-specific
```

All bytes in payloads are 7-bit (top bit clear), matching the on-wire SysEx
constraint. There is no checksum, no terminator, no magic number, and no
device-family marker — the file extension and surrounding mapping
documentation are the only identifiers.

The container is **shared across the entire Midi Fighter line** (Twister,
3D, Spectra, Pro, 64, Classic) — the official utility's import/export code is
generic — but the payload interpretation, header tag set, and number of
elements all vary by device. The Midi Fighter 3D file we have, for example,
has only 2 elements with 192-byte payloads that are NOT tag/value pairs but
a packed per-page array.

### 10.2 Twister: head_block payload

For Midi Fighter Twister, the head_block payload is a sequence of `(tag,
value)` byte pairs matching the `SYSEX_COMMAND_PUSH_CONF` wire format
(§4.1). The tag set has grown over time without ever breaking
compatibility:

| Util ver    | Year         | Pairs | Tags in head_block (in order) |
| ----------- | ------------ | ----: | ----------------------------- |
| 1.1.0–1.2.1 | 2014.04      |    24 | 0..9, 10..23                  |
| 1.2.2, 2.0  | 2014.07–2016 |    26 | 0..9, 10..23, 31, 32          |
| 2.1.2+      | 2018+        |    27 | 0..9, 10..24, 31, 32          |

Tags 0..9, 31, 32 are the actual globals; tags 10..24 are encoder tags that
the utility includes as a "snapshot of the currently-edited encoder"
(firmware discards them during `PUSH_CONF` decode). Writers should match the
latest 27-pair / 54-byte layout for round-trip compatibility with the
current utility; using encoder 0's values for the encoder-tag slice is a
safe default. Readers should accept any of the three sizes.

### 10.3 Twister: element_block payload

Each of the 64 elements (one per banked encoder, `sysex_tag = bank*16 +
encoder + 1`) carries a `(tag, value)` sequence matching the `BULK_XFER`
push payload (§4.2). Three sizes have been observed:

|    M | Pairs | Tags present | Source                                                                               |
| ---: | ----: | ------------ | ------------------------------------------------------------------------------------ |
|   28 |    14 | 10..23       | 2014–2016 utility; also 2018+ utility for untouched encoders                         |
|   30 |    15 | 10..24       | 2018+ utility for encoders that have been edited (adds `encoder_shift_midi_channel`) |
| (26) |  (13) | (10..22)     | Would be expected from a pre-2014 build that predates `is_super_knob`; not observed  |

> **A single file can mix 28- and 30-byte encoder blocks** — confirmed in
> the 2018+ samples. The utility omits tag 24 from an encoder block when the
> user has not visited that encoder since opening the file. Readers must
> not assume uniform size.

Writers should always emit the 30-byte form (all 15 tags, in tag order).
Tag 15 (`switch_midi_type`) is deprecated and is always written as 0.

### 10.4 Worked example (Twister)

First 60 bytes of an `MFT8.mfs` from 2018 (2286 bytes total):

```
00 36                                              ; head_block.N = 54
00 04  01 00  02 08  03 02  04 0a  05 09  06 02   ; globals tags 0..6
07 0b  08 3f  09 7f                                ; globals tags 7..9
0a 00  0b 01  0c 02  0d 02  0e 08  0f 00          ; encoder-tag snapshot 10..15
10 01  11 08  12 01  13 3f  14 00  15 00          ; tags 16..21
16 02  17 00  18 04                                ; tags 22..24
1f 7f  20 7f                                       ; globals tags 31, 32
00 01  01  00 1c                                   ; encoder #1: tag=1, ver=1, M=28
0a 01 0b 01 0c 02 ...                              ; encoder #1 payload (tags 10..)
```

### 10.5 Implementation notes (Twister)

- **Loading**: parse the head_block, then loop reading 64 element_blocks.
  From the head_block payload only tags 0..9, 31, 32 carry meaningful data;
  tags 10..24 are safe to ignore. Per-encoder blocks should be applied like
  a partial `BULK_XFER` push — only the included tags overwrite state.
  Accept head_blocks of 48/52/54 bytes and element payloads of 28 or 30
  bytes; allow these to mix within one file.
- **Saving**: emit the canonical 54-byte head_block (use encoder 0's values
  for the encoder-tag slice 10..24), then 64 element_blocks tag-ordered
  1..64, each with the 30-byte payload. Channel-typed fields
  (`midi_channel`, `switch_midi_channel`, `encoder_midi_channel`,
  `encoder_shift_midi_channel`) are stored **1-indexed on the wire**,
  matching the SysEx convention.
- **Firmware-agnostic content**: the file does NOT contain the raw firmware
  `encoder_config_t` struct, just the tag/value SysEx encoding. A `.mfs`
  produced for one Twister firmware revision works on any other revision
  that speaks the same tag protocol.
- **No device fingerprint**: the file has no marker identifying which DJTT
  device it was exported from — readers must rely on the filename,
  surrounding mapping documentation, or content sniffing. A reasonable
  Twister-vs-not heuristic: _N is in {48, 52, 54}, K is 64, and all element
  payloads are 28 or 30 bytes_.
- **What the official utility validates on import**: essentially nothing
  beyond "the length prefixes don't overflow the file." The head_block
  bytes are passed unchecked to the `PUSH_CONF`-equivalent handler; each
  element is passed to the family-specific plugin which decides what to do
  based on `sysex_tag` and `version`.

---

## 11. Implementation recommendations for a Web MIDI client

**Transport:** Web MIDI API is sufficient — no WebUSB required. Identify
the device by substring match on `"Midi Fighter Twister"` in
`MIDIInput`/`MIDIOutput.name`.

**Round-trip sanity check** at startup:

1. Send Identify Request — verify response carries DJTT manufacturer ID and
   family `0x0005`.
2. Send `PULL_CONF` request — verify global tag–value response.
3. Optionally pull each of the 64 encoders to populate the editor.

**Editor workflow** (mirror the Windows utility):

- Maintain a _pending diff_ of settings in memory.
- "Send to Twister" button: for every changed global tag, send one
  `PUSH_CONF` with all changed `(tag,val)` pairs _plus_ every unchanged
  global — see the §4.1 firmware quirk; for every changed encoder, send a
  single-part `BULK_XFER` push containing only its changed fields. Encoder
  pushes can be sent back-to-back, but insert ~5 ms gaps to be safe
  (firmware disables display while bulk-receiving).
- After each push the device will auto-echo a `PULL_CONF` — use it to
  confirm save and to refresh the UI's "saved state".
- Always finish a push batch with a `PUSH_CONF` so the display re-enables.

**Live LED preview:** when the user picks a color/animation in the UI, send
a Ch1/Ch2/Ch5 runtime message immediately for instant feedback without
writing to EEPROM.

**Save/load files:** the official utility uses the custom binary `.mfs`
format (see §10), which is essentially a concatenation of the `PUSH_CONF`
and `BULK_XFER` wire payloads. Emitting compatible `.mfs` files is
straightforward and gives round-trip with the official Windows utility.

**Things to never do:**

- Don't send `SYSTEM` op 1 (bootloader) or op 2 (factory reset) without
  explicit user confirmation — both cause USB disconnect.
- Don't send any value byte with bit 7 set inside a SysEx (MIDI will
  interpret it as a status byte and abort the message).
- Don't overflow the device's 127-byte SysEx buffer; keep bulk-xfer parts
  ≤ 24 payload bytes.
- Don't try to read serial number from the Identify response — current
  firmware omits it.

---

## 12. Glossary

- **Bank** — one of 4 virtual encoder sets. The 16 physical knobs each have
  4 logical identities depending on which bank is active.
- **Virtual encoder** — `bank * 16 + encoder_in_bank`, range 0..63. Also
  called "banked encoder".
- **Shifted encoder** — each virtual encoder has a phantom partner that
  emits on the `encoder_shift_midi_channel` when a shift action is engaged.
  128 total = 4 × 16 × 2.
- **Super knob** — when enabled per-encoder, the encoder sends a _secondary_
  CC value scaled into the global `[super_knob_start, super_knob_end]`
  window. Useful for macros.
- **Indicator** — the ring of 11 white LEDs around each encoder showing its
  value.
- **RGB segment** — the large color LED at the 6-o'clock position of each
  encoder, driven by switch state or by external CC/Note on Ch1.
- **Detent** — virtual center bump; encoder value snaps near 64, and a small
  under-knob LED changes color when crossing center.
