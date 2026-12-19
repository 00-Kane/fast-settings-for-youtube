# Fast Settings for YouTube

**English** · [Русский](README.ru.md)

A Chrome / Yandex Browser extension (Chromium, Manifest V3) that puts YouTube's audio-track, playback-speed and optional video-quality controls in the player's bottom control bar. Switch between the original audio and a translation with one click, pick from the tracks this video really offers, and adjust playback speed with − and + — without digging through YouTube's Settings menu.

Just left of the Autoplay control sits one compact, white-outlined capsule: the `−  1×  +` speed control, an optional quality button, the audio button with its language code, and a funnel for Audio tracks and settings. Clicking the audio button turns on a translation into your preferred language and shows a white check while it plays. The funnel opens an accordion that closes about 220 ms after the pointer leaves it. The accordion lists **only the audio tracks this video really offers**: the original track is pinned at the top, and every other track sits below it, written in its native language. The interface defaults to English, with seven languages available from the compact language chip inside the accordion.

![The control rail and Audio tracks accordion in the local demo player](docs/player-controls.png)

*The local demo player used by the tests: one outlined control rail with full-height dividers between widgets, and the Audio tracks accordion above it.*

## Features

- **One compact rail.** A 29px capsule with a white outline groups the playback-speed widget, the optional quality button, the audio button (wave, check or lock plus the language code) and the settings funnel. Thin vertical dividers run the full height of the rail and only separate widgets — never the `−`, value and `+` of the speed widget. The active translation is a calm white check beside the code; there is no red fill or pulse. While tracks load or switch, a small loading circle spins immediately left of the language code — only that icon animates, not the rail border. If the translation into the preferred language is already playing while the list is still loading, the white check stays in place instead of the spinner. If the preferred translation is unavailable, a gray lock replaces the spinner and the icon and code turn gray. Hovering the audio widget fills it with the same rectangular translucent background used by the other widgets, without the legacy oval highlight.
- **Playback speed at hand.** Click `−` or `+` for fine `0.05×` steps in the `0.25–2×` range. Hover the current number to open a vertical list of eight presets (`2×`, `1.75×`, `1.5×`, `1.25×`, `1×`, `0.75×`, `0.5×`, `0.25×`), or click it to pin the list. If the pointer reaches the number from `−` or `+`, the list waits `300 ms` of deliberate dwell so passing across the number does not open it; arriving from the video opens immediately, and moving away cancels the wait. Hovering never changes speed: a click on a preset applies it and closes the list. A pinned list closes on `Esc` or a click outside. Keyboard: focus the number, use `Enter`, `Tab` and `Esc`.
- **Optional quality button.** Turn on the HD checkbox in the accordion and a compact button with the current resolution (for example, `1080p`) appears between speed and sound. Its list contains Auto and the levels the player itself reports; the Auto row shows the actual quality. Hover and click follow the same rules as the speed list. Auto follows the player; a fixed level is sent to the player's quality API and applies to the current video only (it is not saved as a preference).
- **Remembers your pace.** A speed chosen in the rail is saved locally and applied to new tabs and videos. The displayed number always follows the player, including changes made in YouTube's own speed menu. Speed can be changed even when the preferred translation is unavailable, and it never changes which audio track is playing or your other preferences.
- **Real tracks only.** The accordion lists exactly what the video offers, with the original track first. Click any row to switch to it directly; the accordion stays open.
- **Settings accordion without the old cards.** The funnel opens it by click, and it closes about 220 ms after the pointer leaves. Its header has only the music-notes icon, **Audio tracks**, a **flags / OFF** switch and the close icon. Below are the native track names, colorful flags or neutral gray letter badges, an **Autoplay translation** switch with an `On new videos · {language}` subline, and a compact `EN` interface-language chip. The bottom line has three icon-only checkboxes — rabbit (speed), HD (quality) and notes (sound). Turn sound off to hide the tracks and autoplay copy while the language chip stays available; hide all three widgets and only a bare settings button remains with an explanation.
- **Autoplay on new videos.** Let the preferred translation turn on automatically on new tabs and videos, or start with the original audio.
- **Seven interface languages.** English is the default. The compact `EN` chip next to the autoplay switch opens **English, Русский, Español, Français, Deutsch, 简体中文 and العربية** as a floating top-layer dropdown: it is never clipped by the accordion when the video has no tracks to show, flips below the chip when there is not enough room above, and stays inside the viewport with its own scrolling if space is tight. All tooltips, toasts, settings and player states are localized, and the choice is saved across tabs without changing audio or other settings.
- **A calm, minimal toolbar popup.** Clicking the extension icon opens one short reminder card: a single screenshot of the control rail inside the YouTube-style player (with a small “Here” callout and no track/country list), a concise hint that it sits just left of Autoplay, and nothing else to configure. English is the default; if you choose another interface language in the player, the popup follows that choice. It contains no duplicate track dashboard or status panels. To disable the extension itself, use the standard switch on the browser's extensions page.

## Install

Full step-by-step guide: [INSTALL.md](INSTALL.md).

1. Clone this repository or download it from GitHub (**Code → Download ZIP**) and extract it.
2. Open `chrome://extensions` (Chrome) or `browser://extensions` (Yandex Browser), enable **Developer mode**, click **Load unpacked** and choose the repository root — the folder that directly contains `manifest.json`.
3. Pin **Fast Settings for YouTube** to the toolbar and refresh any open YouTube tabs.

The repository root is already a loadable unpacked extension; no build step is needed. After updating an already loaded copy, click reload on its card and refresh the YouTube tab. The older public `v1.0.1` release is legacy and shows the previous interface without playback speed or quality controls. The current `v1.1.0` build prepared for Chrome Web Store submission is built with `npm run build:store`.

## How to use

1. Open any regular desktop YouTube video. To switch translations, the video must offer more than one audio track; playback speed works independently.
2. Hover the player: the outlined rail appears just left of the autoplay control. Click the audio button (wave + language code) to enable the translation; the wave is replaced by a white check. Click it again to restore the original. A dimmed rail with a lock means the preferred translation is unavailable for this video; the funnel still opens the track list. Hover the speed number (or the quality button with the current resolution, when enabled) to open its list; click a preset to apply it. Click the number to pin the list; `Esc` or a click outside closes it.
3. Click the funnel to open **Audio tracks**. The original is tagged **Original** and appears first; below it are all other tracks the player returned. Click a row to switch — the accordion stays open. Use the header's **flags / OFF** switch to switch between flags and gray code badges. The **Autoplay translation** switch controls automatic switching on new videos. The compact `EN` chip opens the seven interface languages. The bottom rabbit, HD and notes checkboxes show or hide the speed, quality and sound widgets. The accordion closes by itself when the pointer leaves, as well as by `Esc`, the close icon or a click outside. Settings are optional.
## Privacy and permissions

Read the full [Privacy Policy](PRIVACY.md) (also available in [Russian](PRIVACY.ru.md)).

- `storage` keeps eight preferences locally: `preferredLanguage`, `autoEnable`, `showFlags`, `uiLanguage`, `playbackRate`, `showSpeed`, `showQuality` and `showSound`. Speed is written only after you choose it with the rail; the three visibility flags are written when you toggle the dock checkboxes. Nothing is sent anywhere.
- `https://www.youtube.com/*` and `https://youtube.com/*` let the extension draw its controls, read the available tracks and quality levels, switch audio and adjust quality on the YouTube player, and change playback speed when you choose a speed in the rail.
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
npm test               # 23 unit checks
npm run test:e2e       # 255 Chromium checks; screenshots go to tests/artifacts
npm run build          # dist/fast-settings-for-youtube-v1.1.0.zip
npm run build:store    # dist/fast-settings-for-youtube-v1.1.0-store.zip, manifest at the ZIP root
```

Set `YT_AUDIO_TEST_EXECUTABLE` to a Chromium executable if Playwright's browser is not installed. Unit checks cover language data and dictionaries; E2E covers real extension flows against a local YouTube mock. `dist/` is a local build-output folder and is not committed.

Flag icons: [flag-icons](https://github.com/lipis/flag-icons) © Panayiotis Lipiridis, MIT — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

YouTube is a trademark of Google LLC. Use of this trademark is subject to Google Permissions. Fast Settings for YouTube is an independent product and is not affiliated with, endorsed by, or sponsored by Google LLC or YouTube.
