# mft-web-config

A browser-based configuration utility for the [DJ Tech Tools **Midi Fighter
Twister**](https://store.djtechtools.com/products/midi-fighter-twister). Runs
entirely on the client — no install, no driver, no Windows VM — using the
**Web MIDI API**.

Pairs with the official `.mfs` file format, so configurations round-trip with
the Windows _Midi Fighter Utility_.

## Features

- Connect to the device over USB-MIDI / SysEx (Web MIDI).
- Browse and edit **global settings** — system MIDI channel, side-button
  functions, super-knob range, RGB & indicator brightness.
- Browse and edit all **64 banked encoders** in a single dense table —
  per-encoder MIDI channel/number/type, movement curve, indicator style,
  active/inactive/detent color, switch action, shift channel, super-knob flag.
- Click any color cell to open a palette picker; middle-click any cell to
  **copy that value to all 16 encoders in the same bank**.
- Pending-edit overlay: changes are highlighted until pushed to the device,
  so you can review before committing.
- Load / save `.mfs` files compatible with the official utility.
- Live MIDI monitor showing every CC and Note the device emits — useful for
  verifying mappings.
- Factory-reset button (with two confirmations).
- Auto-adapts to light and dark system color schemes.

## Browser support

Requires the [Web MIDI API](https://caniuse.com/midi). At the time of writing
that means a **Chromium-based browser** (Chrome, Edge, Brave, Opera, Arc, …)
on macOS, Windows, Linux, or ChromeOS. Firefox and Safari do not implement
Web MIDI.

You must grant SysEx permission when the browser prompts.

## Running it

It's a static page, so any HTTP server works. Because the JS is split across
ES modules, `file://` won't load due to CORS — you need a real server.

```sh
# from inside the repo
python3 -m http.server 8000
# then open http://localhost:8000
```

…or any equivalent (`npx serve`, `caddy file-server`, GitHub Pages, …).

## Usage

1. Plug in the Midi Fighter Twister **directly** to USB (no hub).
2. Open the page in a Chromium browser and click 🔗.
3. The app identifies the device and auto-fetches the current configuration.
4. Edit fields. Changed values get an orange outline until you push.
5. Click ⬆️ to write changes to the device. The device confirms by echoing
   its global settings back, and the editor clears the "modified" outlines.

| Button  | Action                                        |
| ------- | --------------------------------------------- |
| 🔗 / ⛓️‍💥 | Connect / disconnect                          |
| ⬇️      | Fetch current settings from device            |
| ⬆️      | Push pending edits to device                  |
| ↩️      | Discard pending edits                         |
| 📂      | Load a `.mfs` file (applied as pending edits) |
| 💾      | Save current settings to a `.mfs` file        |
| 💥      | Factory reset (asks twice)                    |
| 🗑️      | Clear the live MIDI monitor                   |

## Repository layout

```
index.html        markup only
style.css         all styling
src/
├─ main.js        boot + button handlers (the App class)
├─ midi.js        MFTDevice — SysEx framing + protocol
├─ state.js       ConfigState — config + pending diff
├─ mfs.js         .mfs file parse / build
├─ colors.js      color palette interpolation
├─ constants.js   tag tables, enum lists, column metadata
└─ ui/
   ├─ toolbar.js
   ├─ globals.js
   ├─ encoders.js
   ├─ colorpicker.js
   └─ monitor.js
PROTOCOL.md       wire protocol & file format reference
LICENSE           MIT
```

## Protocol reference

[`PROTOCOL.md`](PROTOCOL.md) documents the DJTT SysEx protocol and the `.mfs`
file format in enough detail to write an independent client in any
language. Distilled from the open-source firmware and from analysis of the
official Windows utility.

## Acknowledgements

- DJ Tech Tools for the device and the open-source firmware drop that made
  the protocol legible.
- The third-party [`pymft`](https://github.com/DJTechTools-Toolbox/pymft)
  library, useful as a cross-reference for sane defaults.
- The 2018+ Windows _Midi Fighter Utility_ — `.mfs` round-trip
  compatibility was reverse-engineered against its outputs.

## License

[MIT](LICENSE).

This project is not affiliated with, endorsed by, or supported by DJ Tech
Tools. "Midi Fighter" and "Midi Fighter Twister" are trademarks of their
respective owner.
