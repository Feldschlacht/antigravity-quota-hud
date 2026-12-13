# Antigravity Quota HUD

[日本語](../README.md)

A mod for Antigravity 2.x that displays each model's remaining quota and reset schedule at the bottom of the left sidebar (above the Settings button).
Created to make checking remaining quota and reset times more convenient.

- Download: [antigravity-quota-hud-main.zip](https://github.com/Feldschlacht/antigravity-quota-hud/archive/refs/heads/main.zip)

| Expanded | Collapsed |
| :---: | :---: |
| ![Expanded](images/preview.png) | ![Collapsed](images/collapsed.png) |

## Features
- **Quota Bar & Time Marker**:
  - The weekly limit bar is divided into 7 segments matching the 7-day cycle, helping you gauge your usage pace toward the reset date.
  - A white vertical marker overlays the bar to indicate elapsed time toward the reset (hidden when remaining quota is 100%).
- **Quota & Reset Timestamp**:
  - Displays up to 1 decimal place when fractional (omits `.0` for whole numbers).
  - Shows both the time remaining until reset and the scheduled reset date/time.
- **Auto & Manual Refresh**:
  - Automatically refreshes 3 seconds and 7 seconds after a response finishes, as well as every 2 minutes.
  - Click the HUD anytime to refresh manually.
  - Countdown timers re-render locally every minute without extra network calls.
- **Collapsible View**:
  - Click the chevron (`^`) in the top-right corner to collapse into a compact bar. The open/collapsed state is remembered.
- **Bilingual UI**:
  - Automatically switches between Japanese and English based on Antigravity's display language.

## Usage
- **Install**: Extract the ZIP archive, run `install.bat`, and restart Antigravity.
- **Uninstall**: Run `uninstall.bat`.
- No separate Node.js installation is required; the installer automatically uses the installed `Antigravity.exe` as its runtime.

## Notes
- Official Antigravity updates overwrite `app.asar` and remove the mod. Re-run `install.bat` after updating.
- To automate re-patching after official updates, we recommend using the companion [antigravity-mod-watcher](https://github.com/Feldschlacht/antigravity-mod-watcher), or asking Antigravity to set up a local scheduled watcher tailored to your environment.
- Compatible with the Antigravity Japanese Localization Mod (`antigravity-ja`) and Context HUD ([antigravity-context-hud](https://github.com/Feldschlacht/antigravity-context-hud)).
  - You can use them together individually without `antigravity-mod-watcher`.
  - When using together with `antigravity-ja`, install this mod after `antigravity-ja` (as `antigravity-ja` is not designed to preserve other mods when applied).

## Acknowledgements
Safe Electron `app.asar` patching techniques were learned from kimura's article on the Antigravity Japanese Localization Mod. Thank you.
- Reference: https://note.com/cozy_auklet6005/n/n31d619524bcc
