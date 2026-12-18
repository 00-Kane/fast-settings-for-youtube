# YouTube Audio Switch

**English** · [Русский](README.ru.md)

A **Chrome / Yandex Browser** extension (Chromium, Manifest V3) that adds a translated-audio toggle to the YouTube player. One click turns on a translation into your preferred language; clicking the active red button again returns the **original audio track**.

Next to the toggle is an arrow. It opens an accordion with **only the audio tracks this video actually offers**: the original language sits at the very top, above a divider, and every other available language is listed below it. Language names are written in their own script, with a country flag to the left by default. A setting can replace every flag with a quiet neutral gray short-code badge. The interface is **English by default**, with a visible switch to **Russian** in Settings and in the popup header; native language names stay native in both languages.

[Public repository](https://github.com/00-Kane/youtube-audio-switch) · [Release v1.4.0](https://github.com/00-Kane/youtube-audio-switch/releases/tag/v1.4.0)

![Demo player: original English track is playing, the white RU toggle is left of Autoplay, and the accordion lists this video's tracks with flags](docs/panel-languages.png)

*Screenshot from the local test player, not real YouTube. The original track is at the top, marked **Original** and checked while it plays. Below the divider are the other tracks this video returned. Each row has a flag immediately left of the native language name.*

| Accordion: video's actual audio tracks (flags, default) | Accordion: settings via the top gear |
| --- | --- |
| ![Audio tracks accordion with flags and native names](docs/panel-languages.png) | ![Settings with autoplay and colorful flags switches](docs/panel-settings.png) |

| Accordion: neutral gray code badges | Popup: neutral badges | Preferred-language menu: neutral badges |
| --- | --- | --- |
| ![Accordion in neutral marker mode](docs/panel-languages-neutral.png) | ![Popup in neutral marker mode](docs/popup-neutral.png) | ![Neutral language picker without colorful flags](docs/popup-language-menu-neutral.png) |

| Popup: translation is on | Popup: preferred language menu | Popup: translation available | Popup: preferred language unavailable |
| --- | --- | --- | --- |
| ![Popup active state](docs/popup-active.png) | ![Native language picker with flags](docs/popup-language-menu.png) | ![Popup available state](docs/popup-available.png) | ![Popup unavailable state](docs/popup-unavailable.png) |

| English interface (default): settings | Russian interface: settings | Russian interface: audio tracks |
| --- | --- | --- |
| ![English settings with autoplay, flags and interface language switches](docs/panel-settings.png) | ![Russian settings: Автозапуск перевода, Цветные флаги языков, Язык интерфейса](docs/panel-settings-ru.png) | ![Russian accordion with native language names and original track](docs/panel-languages-ru.png) |

| Popup: Russian interface | Popup: preferred language menu in Russian |
| --- | --- |
| ![Russian popup with active translation and visible EN/RU switch](docs/popup-active-ru.png) | ![Russian preferred-language menu with native names and flags](docs/popup-language-menu-ru.png) |

## What's new in 1.4.0

- **English stays primary; Russian is visible and one click away.** The interface defaults to English for everyone. In Settings, the third card **Interface language** now shows two explicit buttons — **English** and **Русский** — and the popup header has a compact visible **EN / RU** switch. Russian labels are available: `Настройки`, `Язык интерфейса`, `Автозапуск перевода`, `Цветные флаги языков`, `Звуковые дорожки`, etc.
- **Full interface localization, not just a button.** Every player tooltip, toast, error, accordion label, settings card, state line and popup view now follows `uiLanguage`. That includes original-restored / translation-on confirmations, the locked/loading/available/active states, native picker labels, and badges such as `сейчас`, `цель`, `оригинал`. The English copy is unchanged.
- **What is not translated:** language names in pickers remain written in their own native script in both interfaces (`Русский`, `简体中文`, `Deutsch`, `日本語`…). The chosen preferred language, autoplay behavior, colorful-flags setting, playing track and red/white button state are also untouched when the interface language changes.
- **Saved and shared.** The choice is stored as `uiLanguage` (`en` by default, `ru` supported) in `chrome.storage.local`. Switching in the player changes the popup and new tabs; switching in the popup header changes the open player. The visible control always shows both options in their own language names, so Russian speakers can find it from the English default.
- **Bilingual GitHub front page.** This README remains the English main description; the visible language link at the top opens the Russian translation. The GitHub About description is English. All screenshots (English, Russian and neutral marker mode) are generated by the automated test run — you do not need to take them manually.
- **Coverage.** E2E now also verifies the English default, both language buttons in Settings and the popup header, Russian player labels, toasts, tooltips, popup views and badges, persistence in a new tab, switching back to English, and that audio/preferred language/marker style are unaffected. Unit tests verify full key/placeholder parity between the English and Russian dictionaries.

## What's new in 1.3.0

- **New setting: Colorful language flags.** Settings now has a second switch below **Autoplay translation**. “Colorful language flags” is **on by default** and shows the country flags. Turn it off to replace every flag in the in-player accordion, the popup's preferred-language menu and the popup's audio-track list with the minimalist **gray rounded rectangle carrying the short language code** (`EN`, `RU`, `DE`, `ZH`, `JA` and so on) from the first design. The native names and all playback logic stay exactly the same.
- **Display-only, saved and global.** The choice is stored as `showFlags` in `chrome.storage.local`. It applies immediately across the current player and popup, persists in new tabs, and does not change the preferred language, autoplay state, playing track or button color. The setting is independent of autoplay: turning flags off leaves autoplay on if it was on. Switch it back on and the same colorful flags return.
- **Why flags remain the default.** Flags are faster to recognise at a glance and were the primary marker requested for the international version, so they remain on for new installations and existing users. The neutral mode is a deliberate opt-out for people who prefer a calmer palette, fewer colors or more abstract markers. Both modes keep the language name visible, so meaning never depends on a flag or color alone.
- **Coverage.** E2E now also verifies both settings cards, the flags switch on by default, switching to neutral badges in the in-player accordion and popup menus, persistence in a brand-new tab, no audio/autoplay changes while switching style, and restoring flags.

## What's new in 1.2.1

- **Fixed original-track detection.** The 1.2.0 build treated YouTube's `isDefault` field as “this track is the original”. In practice YouTube can put `isDefault` on the dub it automatically selected — for example on `ru.3` while Russian is active — so the active translation was moved into the Original row and the red toggle stopped lighting up. `isDefault` is no longer used to decide which track is original.
- **The original is the track YouTube itself labels as original.** The localized player name is authoritative: `English (US) original`, `Английский (США) оригинал`, `Deutsch (Original)` and similar “original” labels in common UI languages. The legacy `.4` track-id fallback is used only when no label matches, so a track is not made original merely because it is selected or default.
- **Expected behaviour with a Russian translation.** Pick Russian on a video whose original is English: the button turns red with the active check, the `Русский` row below the divider is checked, and the top original row stays unchecked and plain. Click the red button again: playback returns to the original English track, the top row becomes checked, and the button turns white. While a translation is playing, the original row never glows as the active track.
- **Regression coverage.** Unit tests cover `isDefault: true` on the Russian dub and localized original labels. The E2E mock also keeps `isDefault` on the Russian dub and marks the original only through its YouTube-style `original` label.

## What's new in 1.2.0

- **Native language names.** The language lists use each language's own name: `Русский`, `简体中文`, `繁體中文`, `Deutsch`, `Français`, `日本語`, `한국어`, `Español`, `Português` and so on. English is used only for interface sentences, never for the names inside a language list.
- **Flags to the left of each language.** Each row starts with an offline SVG flag of the language's native country. Regional tracks get a matching regional flag where one is known — for example `en-US` → United States, generic `en` → United Kingdom, `pt-BR` → Brazil, `es-419` → Mexico, `zh-Hans` → China, `zh-Hant` → Taiwan. Flags are embedded into the extension; no network requests are made to load them.
- **Only real tracks of this video.** The in-player accordion no longer shows the 59-language catalog. It lists exactly what `getAvailableAudioTracks()` returns for the current video, including regional variants and multiple translations. No catalog languages are added.
- **Original language at the top.** The original audio track of the current video is always the first row, marked **Original**, with a divider underneath it. All other languages offered by the video follow in YouTube's order.
- **Choosing an available language works immediately.** Clicking a translated row switches to that exact player track, saves it as the preferred language and remembers autoplay as on. Clicking the original row switches back to the original track, clears the checked translation and remembers autoplay as off.
- **Turning translation off returns the original track.** Clicking the active red button again calls `setAudioTrack()` with the original track, so both the sound and the checked row return to the original language. The preferred translation stays available for turning translation on again with one click.
- **English interface.** Player tooltips, toasts, errors, the accordion, settings and popup are English. The extension name is now **Audio Switch** (repository: YouTube Audio Switch). The extension also remains usable in any browser language: the initial preferred language is derived from the browser UI language.

## How the controls work

### Main button

The button sits at the left edge of the right-hand controls, immediately **left of the Autoplay toggle**. It shows the short code of the preferred translation (for example `RU`), a small wave icon and a state mark.

| Look | Meaning | Click |
| --- | --- | --- |
| **White** `RU` + play mark + white arrow | A translation into the preferred language exists, but it is not playing right now | Turns on translation: switches to the preferred translated track, button becomes red, remembers autoplay on |
| **Red `#FF0033`** `RU` + check mark + animated wave + red arrow | A translation is playing right now | Turns translation off: switches to the original audio track, button becomes white, remembers autoplay off |
| Dimmed with a **lock** | This video offers no translation into the preferred language | Toggle is disabled; the arrow still opens the accordion |
| Dimmed with a **spinner** | The player is still returning its tracks or a switch is in progress | Toggle is temporarily disabled; the arrow stays available while tracks are loading |

The active red is the exact color of the YouTube logo, `#FF0033`. The inactive button is white with dark icons. Both halves (toggle and arrow) follow the state.

After turning translation on, a short English toast says **“Translation on: Russian”** (or the relevant language). After turning it off, it says **“Original audio restored: English (United States)”**. A failed switch shows **“Couldn't switch the audio track. Please try again.”** and unlocks the button. The switch is confirmed by reading `getAudioTrack()` after `setAudioTrack()`; an error alone is not treated as success.

### Accordion: this video's audio tracks

The arrow opens a dark panel inside the player, above the controls. Its head contains a small **THIS VIDEO** eyebrow, the title **Audio tracks**, and the settings **gear** at the top right.

- Rows are built only from the current player's normalized track list. The original track is moved to the top; all remaining tracks follow in the player's original order. Every row has one flag image on the left, then the **native language name**. The original row also has an **Original** pill.
- The currently playing track is checked: a red-tinted row, border and check mark. While original plays, that is the top row. While a translation plays, that translation row is checked and the original row is not.
- Clicking a translated row immediately calls `setAudioTrack()` with that exact track object, saves its language code as `preferredLanguage`, sets `autoEnable = true`, closes the accordion and shows the confirmation toast.
- Clicking the original row is the same as turning translation off: it switches back to the original track, sets `autoEnable = false`, closes the accordion and restores the original audio. The preferred translation code stays in the button, ready for a one-click toggle-on.
- Regional and duplicate-language tracks are kept as separate rows — the list matches the player's track list one-to-one. No “Popular” or “Other languages” catalog is mixed into this accordion.
- While tracks are still loading, the accordion shows **“Looking for audio tracks…”** and no invented rows. If tracks never arrive, it shows **“No audio tracks available for this video.”**
- The arrow stays enabled when the preferred translation is unavailable or tracks are loading. The accordion closes with the arrow, `Escape`, a click outside, or a row choice. The current keyboard focus and ARIA radiogroup state are maintained.

### Gear: settings

Press the gear at the top right of the accordion (or the back button when in settings) to open **Settings**.

- **Autoplay translation** / **On new tabs and videos** — the switch sets whether a newly opened tab or a newly loaded video should start with a translation into the preferred language when that translation is offered.
- Under the switch, the current state is written in English: **“Currently: On”** or **“Currently: Off”**.
- The explanation says: *“When a Russian translation is available, it turns on automatically in new tabs and videos. The player button remembers your last choice; this setting does not affect the current video.”*
- Changing the gear switch does **not** change the audio of the video already loaded. It applies to newly opened tabs and videos. The button's own toggle-on/off remains the way to change both the current sound and the remembered default.
- Enabling the gear on an already loaded video marks that video as processed, so it does not switch retroactively. A newly opened tab with the setting on and a matching translation available will start with that translated track automatically (once tracks are available and not during an ad).
- **Colorful language flags** / **Off: neutral gray code badges** — the second setting controls how language markers look. With it on (default), every row starts with its country flag. With it off, that same slot shows a small gray rounded rectangle with the short language code (`RU`, `DE`, `ZH` and so on) in the accordion, popup preferred-language menu and popup track list. Below the switch, the state line reads **“Currently: Colorful flags”** or **“Currently: Gray code badges”**. It is a display preference only; it never changes audio, autoplay or the current track, and it applies globally to all lists and tabs.
- **Interface language** / **Player and popup** — the third card shows two visible buttons, **English** and **Русский**, with English selected by default. Clicking localizes the open player, accordion, tooltips, toasts, settings, popup and future tabs immediately. The choice is stored as `uiLanguage` (`en` or `ru`), never changes the preferred translation language, autoplay, marker style or current audio, and leaves every native language name in the lists untouched. In Russian the card reads **Язык интерфейса**, while the buttons keep their native labels.

Relationship between the button, the gear and the list:

1. **Main button on** → switch to the preferred track; store `autoEnable = true`. New tabs and videos with this translation start with it automatically.
2. **Main button off** (or choosing the original row) → switch to original; store `autoEnable = false`. New tabs and videos start with original; the white button waits for a click.
3. **Gear switch** → sets the same stored `autoEnable` for new tabs/videos without changing the current video's sound.
4. **Choosing a translated row in the accordion** → sets that language as preferred, sets `autoEnable = true`, and plays that exact track now. Choosing the original row sets `autoEnable = false` and returns to original.
5. A manual switch through YouTube's native audio menu is respected: it updates the white/red button state but does not trigger a background auto-switch again on that same video.
6. During an ad, auto-switch waits; clicking the toggle shows **“Audio can't be switched during an ad.”**

## Popup: global preferred language

The toolbar popup follows the interface language — English by default, Russian when selected. The header has a compact, visible **EN / RU** switch (the active language is filled red); clicking it changes the popup and the open player. The three sections are:

1. **Preferred language** — a global picker showing all languages in the catalog with their native names and the active marker style: country flags by default, or neutral gray code badges when **Colorful language flags** is off. This is intentionally the place to choose a default for videos you have not opened yet; the full catalog is needed because a video currently on screen may not offer the language you want for future videos. The selected option shows a single check mark. The closed control shows the current flag, short code and native name in flag mode; in neutral mode the flag is hidden and the short code remains. Keyboard support: `Enter`/`Space` opens, arrow keys/Home/End move, `Escape` closes.
2. **In this video** — the current state, a large language-code readout and a mini preview of the player button. The state changes among checking/connecting/waiting, **Translation available**, **Translation is on**, **No translation yet**, no-data unavailable, and idle/outside-video views, all in English.
3. **Audio tracks** — the real tracks of the current video. Each row has the same marker style on the left (offline flag or neutral gray code badge) and the native language name, with `now`, `target` or `original` badges. The count equals the number of tracks the player returned.

The preferred-language selector also works outside a video tab: it stores the language in `chrome.storage.local` for future videos. Selecting a language in the popup updates the preferred target in the open YouTube tab; if autoplay is on it auto-switches to that translation when available, and if autoplay is off it only updates the white target button without changing the current audio. Unavailable preferred languages show a lock and the native flag (or neutral code badge) while still listing the video's real tracks.

## Installation

### Where the files live

- **The repository root is the single source copy of the extension**, and it is itself a ready unpacked extension: `manifest.json` is in the root. Point Chrome or Yandex Browser at a cloned repository root to load it directly.
- **`dist/` is a local build folder only.** It is in `.gitignore`, never pushed to GitHub, and contains only one release archive — `youtube-audio-switch-v1.4.0.zip`. There is no second unpacked copy inside the project: `npm run build` stages the files in a temporary directory outside the repository, builds the ZIP and removes the staging directory. The committed root folder is the only unpacked copy.
- **GitHub Releases** hosts the same built archive. Inside the ZIP there is a single top-level folder `youtube-audio-switch/` with the extension, README, screenshots and third-party notice.

Download [youtube-audio-switch-v1.4.0.zip](https://github.com/00-Kane/youtube-audio-switch/releases/download/v1.4.0/youtube-audio-switch-v1.4.0.zip) and extract it. You need the `youtube-audio-switch` folder containing `manifest.json` next to `README.md`. Locally the same archive is produced by `npm run build` at `dist/youtube-audio-switch-v1.4.0.zip`. If you cloned the repository instead, no extraction is needed: select the repository root.

### Chrome (and other Chromium browsers)

1. Open `chrome://extensions`.
2. Turn on **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the `youtube-audio-switch` folder (the one containing `manifest.json`).
5. Pin the extension from the puzzle icon, then reload already open YouTube tabs (`F5`) so the content scripts connect to the player.

Chrome may remind you that the unpacked extension is not from the store; for this development build that is expected. After changing files, click the reload button on the extension card in `chrome://extensions` and reload the YouTube tab. If you previously loaded a build from an old folder (for example the removed `dist/youtube-audio-switch`), remove that extension card and load the new root or extracted ZIP.

### Yandex Browser

1. Open `browser://extensions` (or menu → **Add-ons** → **Manage extensions**).
2. Turn on **Developer mode**.
3. Click **Load unpacked extension** (the label can vary slightly by version) and choose the `youtube-audio-switch` folder containing `manifest.json` — from the extracted archive or the cloned repository root.
4. Pin the extension and reload open YouTube tabs (`F5`).

## How to use it

1. Click the **Audio Switch** toolbar icon to open the popup. On first run the preferred language follows the browser UI language. Choose another language with the native flag picker if you want a different default for future videos. The popup's **Audio tracks** section shows the current video's tracks.
2. Open a YouTube video that offers a translated audio track: an automatic dub (videos marked **Auto-dubbed** in the description) or a track added by the creator.
3. Hover over the player. The white/red language toggle and arrow appear to the left of Autoplay.
   - A **white button** means the preferred translation is available: click it once to turn it on. The sound switches to the translated track; the button becomes red with a check.
   - A **red button** means translation is on: click it once to return the sound to the original track. The button becomes white again.
   - A **dimmed lock button** means this video offers no translation into the preferred language: the toggle is disabled, but the arrow still opens the real track list so you can choose another available translation or original.
   - A **spinner button** means the player is still returning its track list, or a switch is in progress.
4. Click the **arrow**. The accordion lists only the tracks of this video, with the original at the top above a divider. Pick any row to hear it immediately. The native name, flag and checked state make clear what is playing; original audio is always one click away.
5. Click the **gear** at the top right of the accordion to control **Autoplay translation** for new tabs and videos. The setting is global and saved locally.
6. If opening an already open YouTube tab after installation still shows **Refresh this tab**, reload the tab with `F5` — the connector is injected when the page loads. The preferred language is already saved.

## Limitations and important details

- **A translation must already exist.** The extension does not synthesize speech, translate text or upload audio. It switches audio tracks that YouTube itself offers. No translated track for the preferred language means a locked toggle; the accordion shows only what the player actually returned.
- **Original is not a translation.** A red active button always means a translated track is playing. If the video is already in your language and has no separate translated track into that language, the preferred target is unavailable. The original row in the accordion is the way to return to original audio.
- **How the original is identified.** YouTube's `isDefault` field is ignored for this purpose because it may point at the automatically selected dub. The extension considers a track original when its localized player label contains YouTube's “original” wording (for example English `original` or Russian `оригинал`); if no label matches, only the legacy `.4` id suffix is used as a fallback. If YouTube changes that wording in a language not recognised by the built-in label list, please report the exact track names.
- **Two different language lists.** The in-player accordion is per-video and exact: only actual tracks of this video. The popup's **Preferred language** picker is global and lists the whole supported catalog so you can choose a default before opening future videos. Native names and flags are used everywhere; English is used only for interface copy.
- **Flags are representative.** Some languages are native to many countries. Generic languages use a common origin/native country (for example English → United Kingdom, Spanish → Spain, Portuguese → Portugal, Arabic → Saudi Arabia, Swahili → Tanzania, Chinese Simplified → China, Chinese Traditional → Taiwan). Regional tracks override this when known (`en-US` → United States, `pt-BR` → Brazil, `es-419` → Mexico, etc.). Unknown language codes fall back to a neutral globe icon and an `Intl.DisplayNames` name.
- **Main scenario: regular desktop video pages**, `www.youtube.com/watch?v=…`. The code also has URL handling for top-level `/embed/ID` and `/live/ID`, but those were not checked against live YouTube.
- **Shorts and the mobile site `m.youtube.com` are not supported.** Popup explains that a regular video should be opened for Shorts.
- **Undocumented player API.** The extension uses `getAvailableAudioTracks()`, `getAudioTrack()` and `setAudioTrack()`. This is not a stable public YouTube contract; a site change can require an update.
- **Trusted Types.** YouTube enforces `require-trusted-types-for 'script'`. The MAIN-world script builds the toggle, arrow, accordion, settings and inline icons exclusively with DOM APIs and avoids `innerHTML` and other script sinks. The mock test uses the same CSP header. Flags are loaded as data-URI images (verified to load under the real YouTube CSP).
- **Ads.** While an ad is showing, the extension refuses an audio switch and shows a toast. Autoplay on a new video waits for the ad to finish before applying the translation.
- **Autoplay setting scope.** The gear switch applies to new tabs and videos, not retroactively to the current or already open tabs. The main toggle and choosing a row in the accordion also update the remembered value and the current audio.
- **Development build.** Store publication would require a separate release, privacy policy and review.

## Privacy and permissions

| Permission | Why |
| --- | --- |
| `storage` | Stores `preferredLanguage`, `autoEnable`, the display preference `showFlags` and the interface language `uiLanguage` in `chrome.storage.local`. |
| `https://www.youtube.com/*`, `https://youtube.com/*` | Needed for the extension content scripts to run on YouTube and for the popup to talk to the open tab. |

The extension makes no network requests of its own, does not read the YouTube account and does not send browsing history anywhere. Track data is kept only in the tab's memory and in the popup response. All flags are embedded SVG data URIs and load offline.

## Project structure

```text
manifest.json            Manifest V3, version 1.4.0
README.md / README.ru.md English main documentation and the Russian translation
background.js            minimal service worker (no background work needed)
bridge.js                ISOLATED world: storage.local (language + autoEnable + showFlags + uiLanguage) and popup messaging
shared/
  languages.js           language catalog: English names, native names, short codes, flags, browser default
  core.js                pure logic: track id → code, matching translation, localized original-label detection, original-first split
  flags.js               generated embedded SVG flags (data URIs) for the catalog and regional flags
  i18n.js                English and Russian interface dictionaries, default English, key/placeholder parity
page/
  page.js                MAIN world: player, toggle, arrow, per-video accordion, settings
  page.css               player controls, accordion, flags, toasts
popup/
  popup.html/.css/.js    localized UI: global preferred-language picker, status, actual tracks
icons/                   icons 16/32/48/128 in #FF0033 and source SVG
tests/
  core.test.mjs          unit tests: languages, native names, flags, i18n parity, matching, original-label detection, original-first ordering
  e2e.mjs                end-to-end Chromium test
  fixtures/              local YouTube player mock
docs/                    screenshots generated by E2E
scripts/
  build.ps1              builds the release ZIP in dist/ using temporary staging
  build_flags.mjs        regenerates shared/flags.js from flag-icons
  make_icons.py          redraws PNG icons from the SVG geometry
THIRD_PARTY_NOTICES.md   flag-icons MIT notice
dist/                    local generated output (in .gitignore): only the release ZIP
```

How it fits together:

1. `page/page.js` runs in the page's MAIN world, sees the real `#movie_player` object and its methods. It inserts the control group as the first element of `.ytp-right-controls-left` (fallback: beginning of `.ytp-right-controls`) — left of Autoplay. Toggle and arrow are two buttons in one pill group. Every ~0.6 s it re-reads state and also reacts to `yt-navigate-finish`, `yt-player-updated`, `pageshow` and `visibilitychange`.
2. Track specs come from each player track's `getLanguageInfo()`. `CORE.normalizeTracks` cleans and deduplicates by track id; `CORE.splitTracksOriginalFirst` puts the original above the divider and keeps every other track in player order. Native names and flag keys come from `shared/languages.js`; SVG data URIs come from `shared/flags.js`.
3. `bridge.js` lives in the isolated world: it reads `preferredLanguage`, `autoEnable`, `showFlags` and `uiLanguage` from `chrome.storage.local`, receives page state over `window.postMessage`, saves `SET_LANGUAGE` / `SET_AUTO_ENABLE` / `SET_SHOW_FLAGS` / `SET_UI_LANGUAGE`, includes `showFlags` and `uiLanguage` in `CONFIG` and popup responses, and answers the popup via `chrome.runtime.onMessage`.
4. Popup and accordion change the same stored settings. Selecting a language in the popup saves it and bridge announces the new config to the page; the page updates its target button without a reload. Choosing a track row in the accordion switches directly to that player track, stores its code and sends the updated preference to storage.
5. Autoplay runs once per video+language pair after tracks appear, is confirmed by `getAudioTrack()`, waits through ads, and does not fight a manual native menu switch on the same video.
6. The flags switch sends `SET_SHOW_FLAGS` and stores `showFlags`. The bridge forwards it in `CONFIG`; the player re-renders its track rows with either flag images or gray code spans, while the popup toggles the same marker style via its `data-flags` attribute. Both modes still show native names, so only decoration changes.
7. Interface copy lives in `shared/i18n.js` (`en` and `ru` dictionaries with identical keys/placeholders). `page/page.js` uses `I18N.translate(uiLanguage, key, params)` for every tooltip, toast, state, settings card and panel label; `popup/popup.js` translates its views and static HTML data attributes and updates `html.lang`. Native language labels come from `shared/languages.js` and are intentionally never passed through the UI dictionary. English is the default when storage is missing or unknown.

## Development and tests

Requires Node.js 20+ (tested on Node 25). End-to-end tests use `playwright-core` and full Chromium (not headless-shell).

```powershell
npm install
npx playwright-core install chromium
npm test               # 21 unit checks, including native names, flags and original-first ordering
npm run test:e2e       # 429 checks in Chromium + screenshots in tests/artifacts
npm run flags          # regenerate shared/flags.js from the flag-icons dev dependency
npm run build          # dist/youtube-audio-switch-v1.4.0.zip (only the archive)
```

If Chromium is already installed and you do not want to download Playwright's browser, set:

```powershell
$env:YT_AUDIO_TEST_EXECUTABLE = 'C:\path\to\chrome.exe'
npm run test:e2e
```

Testing the freshly built archive:

```powershell
Expand-Archive dist\youtube-audio-switch-v1.4.0.zip $env:TEMP\yas-release -Force
$env:YT_AUDIO_TEST_EXTENSION = "$env:TEMP\yas-release\youtube-audio-switch"
npm run test:e2e
```

The E2E test loads the unpacked extension in Chromium, substitutes `https://www.youtube.com/*` with a local mock player carrying `Content-Security-Policy: require-trusted-types-for 'script'` and YouTube's `.ytp-right-controls-left` markup, then verifies: placement left of Autoplay; white/off vs red `#FF0033`/on states via polling computed colors; toggle-on and toggle-off returning actual audio to the original track; accordion rows exactly matching the mock player's tracks (default and a custom video with a non-default original order and regional variants); original first above a divider; native endonyms and loaded flag images to the left of names; clicking a translated row switches to the exact track id and persists preference/autoplay; clicking the original row restores original audio; autoplay on next SPA video and in a brand-new tab; manual native switch not fought; gear settings On/Off and no retroactive current-video change; loading state with locked toggle and empty accordion message; timeout error and unlock; popup English and native UI, global flag picker (59 options with loaded flags and a single check mark), active/available/unavailable/idle views, native tracks with flags and badges, height ≤ 600 px in all tested states; controls removed outside a video; zero console errors. The interface-language scenario switches to Russian from the gear settings, verifies Russian labels, toasts, tooltips, popup views and badges, checks persistence in a new tab, then returns to English from the visible EN/RU popup header without altering audio or preferences. In the default fixture and the custom-track fixture, `isDefault` sits on the automatically selected dub (Russian or German) while the original is identified only by its YouTube-style `original` label — this reproduces the 1.2.0 bug and makes the red active state, the checked translation row and the original restore a regression test. Popup tests stub only `chrome.tabs.query` to point at the real YouTube tab; `chrome.tabs.sendMessage` is real. A separate exploratory check loads the extension on a real YouTube watch page and verifies injection under live CSP and that a flag data URI loads (not part of the automated suite).

## Credits

- Flag SVGs: [flag-icons](https://github.com/lipis/flag-icons) © Panayiotis Lipiridis, MIT license. The full notice is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); generated assets live in `shared/flags.js`.
- English and Russian interface copy: written for this project. The English version is the primary documentation and default UI language.

## Possible next steps

- Search or type-to-filter in the global preferred-language menu.
- A keyboard shortcut for toggling translation.
- Support for Shorts and mobile YouTube.
- More interface translations beyond English and Russian.
- Store publication.
