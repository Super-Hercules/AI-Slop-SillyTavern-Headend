# AI-Slop-SillyTavern-Headend
As the name said, this is AI SLOP and a headend for [SillyTavern](https://docs.sillytavern.app/).At the moment, we (me and my LLM friends) only have created about 10% of the whole project😠.But we are 100% following the original code(really?), even though I chose the [endfield-ui](https://github.com/hhikr/endfield-ui-skill) skill to polished it and rearranged the setting menu.

## Europa shell v23

The static Europa / Endfield-style shell is available in the `codex/europa-shell-v23` branch.

- The home surface and orbital splash sequence are included with their required assets.
- AI response and API connection surfaces preserve SillyTavern-compatible IDs and ordering where the shell exposes them.
- The prompt manager remains an empty extension slot. Prompt rows and the **SPreset Editor** entry are supplied dynamically by the active preset and extension.
- The prototype does not connect to an API, persist credentials, or send test messages.

Bundled Endfield and Saira license files are kept under `assets/endfield/`.
