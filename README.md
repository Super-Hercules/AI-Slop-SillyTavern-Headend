# AI-Slop-SillyTavern-Headend

A static Europa-style front-end shell for SillyTavern, built as a visual prototype around the original settings structure.

## Included

- Europa / Endfield-inspired home surface with the fixed-camera Europa horizon and orbital splash sequence.
- A draggable, collapsible AI response configuration window.
- API connection and response-setting surfaces that preserve SillyTavern-compatible IDs and ordering where the shell exposes them.
- The prompt manager container remains an empty extension slot: prompt rows and the **SPreset Editor** entry are supplied dynamically by the active preset/extension, rather than being hard-coded here.

## Run locally

Serve `europa-shell/` from a local HTTP server, then open `index.html`. For example:

```bash
python3 -m http.server 4173 --directory europa-shell
```

The shell is intentionally static: it does not connect to an API, persist credentials, or send test messages. The real SillyTavern installation remains separate.

## Asset and license notes

The bundled Endfield UI stylesheet and Saira font retain their upstream license files at `assets/endfield/LICENSE` and `assets/endfield/Saira-OFL.txt`. The splash imagery and shell assets are included for this project prototype.

## Status

This is an evolving head-end prototype, not a replacement for the SillyTavern runtime. Extension-provided UI can change with the selected preset or remote extension version.

