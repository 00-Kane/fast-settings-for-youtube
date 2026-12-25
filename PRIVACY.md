# Fast Settings for YouTube Privacy Policy

**English** · [Русский](PRIVACY.ru.md)

_Last updated: December 25, 2026._

Fast Settings for YouTube is an independent browser extension for Chrome and Yandex Browser. This policy explains what the extension processes, why it needs that information, and how you can control it. It covers the extension distributed through the Chrome Web Store and builds from the public repository.

## In short

Fast Settings for YouTube switches between audio tracks that YouTube already provides, adjusts the video's playback speed and its playback quality. It reads the information needed to show those controls and keeps your choices on your device. It has no accounts, analytics, advertising, telemetry, or developer-operated servers. The developer does not receive the information the extension handles.

## Information the extension handles

### YouTube page and player data

Only on YouTube pages where the extension is active, it reads the following information locally:

- the video identifier from the page address and the YouTube player;
- the identifiers, language codes, and display names of the audio tracks the player exposes;
- which track is original or currently playing, and whether a track is available, selected, or active;
- the quality levels the player exposes and its current quality level, so the optional quality button and its Auto row can show them.

Fast Settings for YouTube uses this information to draw its controls, list the tracks and quality levels this video offers, and switch playback to the track or quality you select. Page and playback data stays in memory for the current page session. The extension does not save it as browsing history or transmit it to the developer.

### Preferences

Fast Settings for YouTube stores nine preferences locally in your browser profile using `chrome.storage.local`, which is not synchronized by Chrome Sync. The speed preference is written only after you choose a speed with the extension's rail or a shortcut. The three visibility preferences are written when you toggle the checkboxes at the bottom of the settings accordion:

| Preference | What it controls |
| --- | --- |
| `preferredLanguage` | The translation language you want the player button to target |
| `autoEnable` | Whether that translation turns on automatically for new tabs and videos |
| `showFlags` | Display country flags or letter codes beside audio tracks |
| `uiLanguage` | The language of the extension's own player controls, settings, popup, and messages |
| `playbackRate` | The playback speed you chose with the extension, as a number from `0.25` to `3` when offered by YouTube |
| `showSpeed` | Whether the playback-speed widget is shown in the control rail |
| `showQuality` | Whether the optional quality button is shown in the control rail |
| `showSound` | Whether the audio button, tracks and autoplay copy are shown |
| `hotkeys` | Whether shortcuts are enabled and which keys are assigned |

Shortcuts are off by default. When enabled, the extension checks Alt combinations locally on video pages against your bindings. It skips text inputs and does not log keystrokes. Only the selected bindings and switch state are saved when configuring shortcuts.

The extension uses the system locale and browser languages locally to suggest initial audio and interface languages. The extension uses these preferences only to provide its features and keep your choices consistent between YouTube tabs and new videos.

## How the information is used

Fast Settings for YouTube uses the information described above only to:

- display the audio button, track list, and settings;
- switch among audio tracks the video already offers, or restore the original track;
- adjust the playback speed of the video when you choose a speed in the rail or with a shortcut;
- adjust the video's quality when you choose a level, and read the levels and current quality the player reports;
- remember your language, autoplay, flag-style, interface-language, playback-speed, widget visibility and keyboard shortcut choices.

The developer does not sell, rent, share, or use this information for advertising, profiling, credit decisions, or any purpose unrelated to those features. The developer cannot read it because the extension does not send it to the developer.

## Sharing and network activity

The extension does not initiate network requests. It does not include accounts, cookies that it creates, analytics, telemetry, crash reports, advertising, or remotely hosted code. Language flags are bundled, so they work offline. Your preferences stay in local extension storage.

YouTube and your browser are separate services that process data under their own policies. This policy describes Fast Settings for YouTube only; it does not describe or limit what YouTube or the browser does.

## Retention and your choices

Your preferences remain in local extension storage until you change them, uninstall Fast Settings for YouTube, or remove the extension's data through your browser. There is no developer-held copy to delete. Page and playback data held in memory is discarded when the page is reloaded or closed, or when the tab is closed.

Open the three-line menu in the player for playback settings. Use the globe in the extension popup to change language preferences. In Chrome, you can remove the extension's local data by removing Fast Settings for YouTube from `chrome://extensions` or clearing its data through the browser. The equivalent page in Yandex Browser is `browser://extensions`.

## Permissions

- **`storage`** stores the nine preferences listed above on your device.
- **`https://www.youtube.com/*` and `https://youtube.com/*`** let the extension draw its controls in the YouTube player, read the available audio tracks, quality levels and current state, switch audio or quality when you choose them, and adjust playback speed when you choose a speed in the rail or with a shortcut. The extension does not request access to any other website.

Fast Settings for YouTube requests no optional permissions. See the [README](README.md#privacy-and-permissions) for a user-facing summary.

## Limited Use

Fast Settings for YouTube's use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements. The extension limits its use of user data to providing its disclosed audio-track, playback-speed and optional quality controls and remembering the user's preferences. It does not transfer that data to third parties, use it for advertising, or allow humans to read it.

## Security

Fast Settings for YouTube processes the information described above locally and does not transmit it to the developer. No method of storage or processing can be guaranteed completely secure, but the extension avoids collecting or retaining information it does not need for its single purpose.

## Changes to this policy

If the extension's data handling changes, this policy will be updated before the changed behavior is released. The revision date at the top of this page will be updated, and the current version will remain available in the [public repository](https://github.com/00-Kane/fast-settings-for-youtube).

## Contact

Questions about Fast Settings for YouTube or this policy can be sent through the public [issue tracker](https://github.com/00-Kane/fast-settings-for-youtube/issues). Issues are public, so please do not include private information or account details.

---

YouTube is a trademark of Google LLC. Use of this trademark is subject to Google Permissions. Fast Settings for YouTube is an independent product and is not affiliated with, endorsed by, or sponsored by Google LLC or YouTube.
