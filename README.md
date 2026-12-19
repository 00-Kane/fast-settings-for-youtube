# Sound & Speed Control for YouTube

**English** · [Русский](README.ru.md)

A Chrome / Yandex Browser extension (Chromium, Manifest V3) that puts YouTube's audio-track and playback-speed controls in the player's bottom control bar. Switch between the original audio and a translation with one click, pick from the tracks this video really offers, and adjust playback speed with − and + — without digging through YouTube's Settings menu.

Just left of the Autoplay control are the compact `−  1×  +` speed widget and the audio button. One click turns on a translation into your preferred language; clicking the red-outlined button again returns the original audio. The arrow beside it opens **only the audio tracks this video really offers**: the original track is pinned at the top, and every other track sits below it, written in its native language. The interface defaults to English, with seven languages available in Settings.

![Playback speed set to 1.25× and the RU audio button in YouTube's bottom control bar](docs/player-controls.png)

*In the player's bottom control bar: the playback-speed control (`−  1.25×  +`) and the audio-button capsule sit just before YouTube's native controls.*

## Features

- **One-click translation toggle.** A transparent capsule with a white outline means off; a red outline means a translation is playing. Click the red-outlined button to return to the original track. While tracks load or switch, a bright arc travels around the capsule border instead of using a spinner or reserving empty space inside the button.
- **Playback speed at hand.** A compact `−  1×  +` widget with its own transparent background and white outline sits immediately left of the audio switch. Click `−` or `+` directly for fine `0.05×` steps in the `0.25–2×` range — no menu opens; the hovered button enlarges under the pointer so the hit is obvious. Hover the current number to open a vertical preset menu upward (`2×` at the top, `1×` at the bottom). The resting speed number is `14px`, optically matched to the 14px sound-wave icon; it grows to `18px` while hovered or open, matching the preset digits. Hovering only reveals presets; a click applies the speed. If the pointer reaches the current number after hovering `−` or `+`, the menu waits `300 ms` of deliberate dwell so passing across the number does not open it; moving away cancels the wait, and clicking the number opens immediately. Coming to the number directly from the video opens the menu without delay. On a touch screen, tap the current number; with a keyboard, focus it and press `Enter`, use `Tab` to reach the buttons, and `Esc` to close.
- **Remembers your pace.** A speed chosen in the strip is saved locally and applied to new tabs and videos. The displayed number always follows the player, including changes made in YouTube's own speed menu. Speed can be changed even when the preferred translation is unavailable, and it never changes which audio track is playing or your other preferences.
- **Real tracks only.** The accordion lists exactly what the video offers, with the original track first. Click any row to switch to it directly.
- **Native names, two marker styles.** Language names stay in their own script. Show colorful country flags or turn on **Gray code badges** to replace them with minimal neutral markers.
- **Autoplay on new videos.** Let the preferred translation turn on automatically on new tabs and videos, or start with the original audio.
- **Seven interface languages.** English is the default. The gear → third settings card opens an accordion with **English, Русский, Español, Français, Deutsch, 简体中文 and العربية**. All tooltips, toasts, settings and player states are localized, and the choice is saved across tabs without changing audio or other settings.

## Install

Full step-by-step guide: [INSTALL.md](INSTALL.md).

1. Download [youtube-audio-switch-v1.0.1.zip](https://github.com/00-Kane/sound-speed-control-for-youtube/releases/download/v1.0.1/youtube-audio-switch-v1.0.1.zip) and extract it.
2. Open `chrome://extensions` (Chrome) or `browser://extensions` (Yandex Browser), enable **Developer mode**, click **Load unpacked** and choose the `youtube-audio-switch` folder that contains `manifest.json`.
3. Pin **Sound & Speed Control** to the toolbar and refresh any open YouTube tabs.

If you cloned this repository, load the repository root as the unpacked extension — no build step is needed. After updating an already loaded extension, click reload on its card and refresh the YouTube tab.

The published `v1.0.1` download contains the audio-track controls only. Playback speed is in the `v1.1.0` development build on `main`: load a fresh clone of the repository root (or a locally built archive) to test it until that version is released.

## How to use

1. Open any regular desktop YouTube video. To switch translations, the video must offer more than one audio track; playback speed works independently.
2. Hover the player: the speed number, audio button, and arrow appear just left of the autoplay control. The audio button is marked with the current translation language. Click the audio button to enable the translation; click the red-outlined button again to restore the original. A dimmed, disabled capsule means the preferred translation is unavailable for this video; the arrow still opens the track list.
3. Click the arrow to open **Audio tracks**. The original is tagged **Original** and appears first; below it are all other tracks the player returned. Click a row to switch. Click the gear to change autoplay, flag style or interface language. Settings are optional.
## Privacy and permissions

Read the full [Privacy Policy](PRIVACY.md) (also available in [Russian](PRIVACY.ru.md)).

- `storage` keeps five preferences locally: `preferredLanguage`, `autoEnable`, `showFlags`, `uiLanguage` and `playbackRate`. Speed is written only after you choose it with the strip. Nothing is sent anywhere.
- `https://www.youtube.com/*` and `https://youtube.com/*` let the extension draw its controls, read the available tracks and switch audio on the YouTube player, and adjust playback speed when you choose a speed in the strip.
- No accounts, analytics, remote code or extension-initiated network requests. Flags are bundled and work offline. The extension is independent of YouTube and not affiliated with Google.

## Limitations

- The extension switches only audio tracks that YouTube already provides; it does not generate translations. A missing preferred translation locks the button, while other available tracks remain selectable.
- The original is identified by YouTube's original label (including localized labels), not by the `isDefault` flag. The player's internal audio methods may change over time.
- Audio switching is unavailable during ads. Shorts and mobile YouTube are not supported; the main target is the desktop watch page.
- Speed chosen with the extension's strip is remembered for new tabs and videos. Changes made in YouTube's native speed menu update the number but do not overwrite the speed saved by the extension. Speed changes are unavailable during ads.

## Development

```powershell
npm install
npx playwright-core install chromium
npm test               # 23 unit checks
npm run test:e2e       # 732 Chromium checks; screenshots go to tests/artifacts
npm run build          # dist/sound-speed-control-for-youtube-v1.1.0.zip
npm run build:store    # dist/sound-speed-control-for-youtube-v1.1.0-store.zip, manifest at the ZIP root
```

Set `YT_AUDIO_TEST_EXECUTABLE` to a Chromium executable if Playwright's browser is not installed. Unit checks cover language data and dictionaries; E2E covers real extension flows against a local YouTube mock. `dist/` is a local build-output folder and is not committed.

Flag icons: [flag-icons](https://github.com/lipis/flag-icons) © Panayiotis Lipiridis, MIT — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

YouTube is a trademark of Google LLC. Use of this trademark is subject to Google Permissions. Sound & Speed Control is an independent product and is not affiliated with, endorsed by, or sponsored by Google LLC or YouTube.
