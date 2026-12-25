# Fast Settings for YouTube

**English** · [Русский](README.ru.md)

Fast Settings adds playback speed, quality and audio controls to YouTube in Chrome and Yandex Browser. All three controls are visible on first install and stay available whenever YouTube shows its controls.

![Audio tracks in the test player](docs/player-controls.png)

## Features

- **Speed.** Adjust speed from 0.25× to 2× in 0.05× steps, up to 3× when the player offers extended Premium speeds. In compact mode, click the speed value for presets. In narrow players the rail moves above the native controls.
- **Quality.** Select a resolution offered by the player. The choice applies to this video only.
- **Audio.** The wave and language code turn on translation. A check means the translation is playing. A lock means that track is unavailable.
- **Track labels.** In Audio tracks, use the flag or ABC to choose between flags and language codes. The extension remembers this choice.
- **Keyboard shortcuts.** Off by default. Click the extension icon, then the keyboard to enable, customize or test shortcuts. `Alt+A` toggles audio, `Alt+Q` opens quality selection (arrows, Enter, Esc), and `Alt+,` and `Alt+.` adjust speed. Bindings use physical key positions. Press Backspace while editing to clear a binding. Restoring defaults keeps the switch in its current state.
- **Languages.** The extension uses the system locale reported by your browser. Click the extension icon, then the globe to set interface and audio languages independently. Choose Auto to restore the system preference.

## Install

Full step-by-step guide: [INSTALL.md](INSTALL.md).

1. Clone this repository or download it from GitHub (**Code → Download ZIP**) and extract it.
2. Open `chrome://extensions` (Chrome) or `browser://extensions` (Yandex Browser), enable **Developer mode**, click **Load unpacked** and choose the repository root — the folder that directly contains `manifest.json`.
3. Pin **Fast Settings for YouTube** to the toolbar and refresh any open YouTube tabs.

The repository root is already a loadable unpacked extension; no build step is needed. After updating an already loaded copy, click reload on its card and refresh the YouTube tab. The older public `v1.0.1` release is legacy and shows the previous interface without playback speed or quality controls. The current `v1.3.0` build prepared for Chrome Web Store submission is built with `npm run build:store`.

## How to use

1. Open any regular desktop YouTube video. To switch translations, the video must offer more than one audio track; playback speed works independently.
2. Click the three lines to the left of Autoplay. The original and your preferred translation appear first when available. Selecting a translation plays it immediately and remembers the language.
3. Click the language code to switch between original and translation for this video only. Choosing Original in the list also keeps your language preference.
4. **Auto-translate new videos** is off by default. Turn it on to start new videos in your preferred language when available. Otherwise the extension chooses the original when the player identifies it. Manual switching leaves this setting unchanged.
5. Use the buttons below the list to hide or restore controls. Press Esc to close the menu.

## Privacy and permissions

Read the full [Privacy Policy](PRIVACY.md) (also available in [Russian](PRIVACY.ru.md)).

- `storage` keeps nine preferences locally: `preferredLanguage`, `autoEnable`, `showFlags`, `uiLanguage`, `playbackRate`, `showSpeed`, `showQuality`, `showSound` and `hotkeys`. Speed is written only after you choose it with the rail or a shortcut. The three visibility flags are written when you toggle the dock checkboxes. Nothing is sent anywhere.
- `https://www.youtube.com/*` and `https://youtube.com/*` let the extension draw its controls, read the available tracks and quality levels, switch audio and adjust quality on the YouTube player, and change playback speed when you choose a speed in the rail or with a shortcut.
- No accounts, analytics, remote code or extension-initiated network requests. Flags are bundled and work offline. The extension is independent of YouTube and not affiliated with Google.

## Limitations

- The extension switches only audio tracks that YouTube already provides; it does not generate translations. A missing preferred translation locks the button, while other available tracks remain selectable.
- The original is identified by YouTube's original label (including localized labels), not by the `isDefault` flag. The player's internal audio methods may change over time.
- Audio switching is unavailable during ads. Shorts and mobile YouTube are not supported; the main target is the desktop watch page.
- Speed chosen with the extension's rail is remembered for new tabs and videos. Changes made in YouTube's native speed menu update the number but do not overwrite the speed saved by the extension. Speed changes are unavailable during ads.
- The quality button only offers levels reported by the player; it does not force a format the player cannot serve. Quality choice applies to the current video and starts again from Auto on the next one.

## Development

```powershell
npm install
npx playwright-core install chromium
npm test               # 26 unit checks
npm run test:e2e       # Chromium checks; screenshots go to tests/artifacts
npm run build          # dist/fast-settings-for-youtube-v1.3.0.zip
npm run build:store    # dist/fast-settings-for-youtube-v1.3.0-store.zip, manifest at the ZIP root
```

Set `YT_AUDIO_TEST_EXECUTABLE` to a Chromium executable if Playwright's browser is not installed. Unit checks cover language data and dictionaries; E2E covers real extension flows against a local YouTube mock. `dist/` is a local build-output folder and is not committed.

Flag icons: [flag-icons](https://github.com/lipis/flag-icons) © Panayiotis Lipiridis, MIT — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

YouTube is a trademark of Google LLC. Use of this trademark is subject to Google Permissions. Fast Settings for YouTube is an independent product and is not affiliated with, endorsed by, or sponsored by Google LLC or YouTube.
