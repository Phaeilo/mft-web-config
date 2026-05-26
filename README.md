# mft-web-config

> **Live demo:** [phaeilo.github.io/mft-web-config](https://phaeilo.github.io/mft-web-config/)

[![Screenshot of mft-web-config showing the encoder table mid-edit](docs/screenshot.webp)](https://phaeilo.github.io/mft-web-config/)

A browser-based configuration utility for the [DJ Tech Tools **Midi Fighter
Twister**](https://store.djtechtools.com/products/midi-fighter-twister). Runs
entirely in the browser: no install, no driver, no Windows VM, no native
binary at all; using the **Web MIDI API**.

The official _Midi Fighter Utility_ exists for Windows and macOS, but this
project runs on **anything with a Chromium-based browser** (including Linux
and ChromeOS), and **round-trips cleanly with the official utility's `.mfs`
file format**, so you can move between the two without losing state.

## Features

- **Connect over USB-MIDI (Web MIDI)** — OS-agnostic; works on Linux,
  macOS, Windows, and ChromeOS.
- **Edit global settings** — system MIDI channel, side-button assignments,
  super-knob range, brightness, etc.
- **Edit all 64 banked encoders** in a single dense table — MIDI
  channel/number/type, colors, switch action, …
- **Color picker** on every color cell.
- **Middle-click any cell to copy that value to all 16 encoders in the
  same bank** — turns a 64-knob bulk edit into a single click.
- **Pending-edit overlay:** changes are highlighted until pushed to the
  device, so you can review before committing.
- **Round-trip with `.mfs` files** from the official utility — load and
  save are byte-compatible.
- **Live MIDI monitor** showing every CC and Note the device emits —
  useful for verifying mappings.
- **Factory reset.**
- **Theming:** adapts to system light/dark mode.

## Not in scope

- **Firmware updates.** Firmware is flashed via Atmel DFU after rebooting
  the device into bootloader mode — it doesn't travel over the MIDI
  protocol. Use the official utility, or any compatible Atmel DFU tool
  (e.g. `dfu-programmer`).
- **Other DJTT devices.** The `.mfs` container is shared across the Midi
  Fighter line, but the payload semantics are Twister-specific. Only the
  Twister is supported here.
- **Editing multiple devices at once.** One Twister at a time.
- **Old firmware.** Only validated against the firmware shipping on the
  author's device (~2020 onward). Much older firmwares may behave
  differently.
- **Replicating the official utility's look and feel.** This tool
  deliberately prioritises a denser, faster editing surface over a
  faithful recreation of the Windows/Mac utility.

## Browser support

Requires the
[Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API).
At the time of writing that means **Chrome, Edge, or any Chromium-based
browser** on macOS, Windows, Linux, or ChromeOS. Firefox and Safari do not
implement Web MIDI.

You must grant MIDI access permission when the browser prompts.

## Running it

**Hosted:** [phaeilo.github.io/mft-web-config](https://phaeilo.github.io/mft-web-config/) — runs straight from GitHub Pages.

**Locally:** it's a static page, so any HTTP server works. Because the JS
is split across ES modules, `file://` won't load due to CORS — you need a
real server.

```sh
# from inside the repo
python3 -m http.server 8000
# then open http://localhost:8000
```

…or any equivalent (`npx serve`, `caddy file-server`, GitHub Pages, …).

## Usage

1. Plug the Midi Fighter Twister into USB.
2. Open the page in a Chromium browser and click 🔗.
3. The app identifies the device and auto-fetches the current
   configuration.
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
| 💥      | Factory reset                                 |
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

[`PROTOCOL.md`](PROTOCOL.md) documents the DJTT SysEx protocol and the
`.mfs` file format in enough detail to write an independent client in any
language. Distilled from the open-source firmware and from analysis of the
official Windows utility.

## Acknowledgements

- **DJ Tech Tools** — for building a genuinely lovely bit of gear (the
  Twister is the most satisfying physical controller I own) and for
  shipping its firmware as open source, which made writing this client
  possible.
- The third-party [`pymft`](https://github.com/DJTechTools-Toolbox/pymft)
  library, useful as a cross-reference for sane defaults.
- The 2018+ official _Midi Fighter Utility_ — `.mfs` round-trip
  compatibility was reverse-engineered against its outputs.

## Disclaimer

This project is not affiliated with, endorsed by, or supported by DJ Tech
Tools. "Midi Fighter" and "Midi Fighter Twister" are product names of DJ
Tech Tools.

Most of this was _vibe coded_ — written in fast, AI-assisted iterations
and verified by hand against a real device rather than via a rigorous
test suite. It works as expected in normal use, but as with any
software it may contain bugs or inaccuracies, particularly around
edge-case firmware behaviour or unusual `.mfs` files.

**Use at your own risk.** The operations this tool performs are the same
ones the official utility performs, over the documented SysEx protocol,
and should all be reversible (factory reset).
That said, no warranty is provided: if you manage to brick or corrupt
something using this tool, you're on your own.

## License

[MIT](LICENSE).
