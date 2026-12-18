# Audio Switch — translated audio tracks for YouTube™

**English** · [Русский](README.ru.md)

A Chrome / Yandex Browser extension (Chromium, Manifest V3) that adds an audio button to YouTube. One click turns on a translation into your preferred language; clicking the red button again returns the original audio.

Next to the button is an arrow that opens **only the audio tracks this video really offers**. The original track is pinned at the top; every other track sits below it, written in its native language. The interface defaults to English, with seven languages available in Settings.

![Live YouTube player with the Audio Switch accordion open: original track on top, native language names and neutral gray code badges](docs/player-youtube.png)

*Live YouTube player. The screenshot shows neutral gray code badges; colorful country flags are on by default.*

## Features

- **One-click translation toggle.** White means off; red means a translation is playing. Click the red button to return to the original track.
- **Real tracks only.** The accordion lists exactly what the video offers, with the original track first. Click any row to switch to it directly.
- **Native names, two marker styles.** Language names stay in their own script. Show colorful country flags or turn on **Gray code badges** to replace them with minimal neutral markers.
- **Autoplay on new videos.** Let the preferred translation turn on automatically on new tabs and videos, or start with the original audio.
- **Seven interface languages.** English is the default. The gear → third settings card opens an accordion with **English, Русский, Español, Français, Deutsch, 简体中文 and العربية**. All tooltips, toasts, settings and player states are localized, and the choice is saved across tabs without changing audio or other settings.

![Audio Switch settings: Autoplay translation, Colorful language flags, and the interface-language accordion collapsed to English](docs/player-settings.jpg)

*Settings: autoplay, colorful flags or neutral gray code badges, and the interface-language accordion — English by default, with six more languages inside.*

## Install

Full step-by-step guide: [INSTALL.md](INSTALL.md).

1. Download [youtube-audio-switch-v1.0.1.zip](https://github.com/00-Kane/youtube-audio-switch/releases/download/v1.0.1/youtube-audio-switch-v1.0.1.zip) and extract it.
2. Open `chrome://extensions` (Chrome) or `browser://extensions` (Yandex Browser), enable **Developer mode**, click **Load unpacked** and choose the `youtube-audio-switch` folder that contains `manifest.json`.
3. Pin **Audio Switch** to the toolbar and refresh any open YouTube tabs.

If you cloned this repository, load the repository root as the unpacked extension — no build step is needed. After updating an already loaded extension, click reload on its card and refresh the YouTube tab.

## How to use

1. Open a regular YouTube video that offers more than one audio track.
2. Hover the player: the audio button and its arrow appear just left of the autoplay control, marked with the current translation language. Click the button to enable the translation; click the red button again to restore the original. A locked button means the preferred translation is unavailable for this video; the arrow still opens the track list.
3. Click the arrow to open **Audio tracks**. The original is tagged **Original** and appears first; below it are all other tracks the player returned. Click a row to switch. Click the gear to change autoplay, flag style or interface language. Settings are optional.
## Privacy and permissions

Read the full [Privacy Policy](PRIVACY.md) (also available in [Russian](PRIVACY.ru.md)).

- `storage` keeps four preferences locally: `preferredLanguage`, `autoEnable`, `showFlags` and `uiLanguage`. Nothing is sent anywhere.
- `https://www.youtube.com/*` and `https://youtube.com/*` let the extension draw its controls, read the available tracks and switch audio on the YouTube player.
- No accounts, analytics, remote code or extension-initiated network requests. Flags are bundled and work offline. The extension is independent of YouTube and not affiliated with Google.

## Limitations

- The extension switches only audio tracks that YouTube already provides; it does not generate translations. A missing preferred translation locks the button, while other available tracks remain selectable.
- The original is identified by YouTube's original label (including localized labels), not by the `isDefault` flag. The player's internal audio methods may change over time.
- Audio switching is unavailable during ads. Shorts and mobile YouTube are not supported; the main target is the desktop watch page.

## Development

```powershell
npm install
npx playwright-core install chromium
npm test               # 21 unit checks
npm run test:e2e       # 519 Chromium checks; screenshots go to tests/artifacts
npm run build          # dist/youtube-audio-switch-v1.0.1.zip
npm run build:store    # dist/youtube-audio-switch-v1.0.1-store.zip, manifest at the ZIP root
```

Set `YT_AUDIO_TEST_EXECUTABLE` to a Chromium executable if Playwright's browser is not installed. Unit checks cover language data and dictionaries; E2E covers real extension flows against a local YouTube mock. `dist/` is a local build-output folder and is not committed.

Flag icons: [flag-icons](https://github.com/lipis/flag-icons) © Panayiotis Lipiridis, MIT — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

YouTube is a trademark of Google LLC. Use of this trademark is subject to Google Permissions. Audio Switch is an independent product and is not affiliated with, endorsed by, or sponsored by Google LLC or YouTube.
