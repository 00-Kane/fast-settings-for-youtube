# Install Fast Settings for YouTube

**English** · [Русский](INSTALL.ru.md) · [README](README.md)

Fast Settings for YouTube is installed as an unpacked Chromium extension. You need a permanent folder containing `manifest.json` — either the extracted release or this repository root.

## Open the extensions page

Type one of these addresses into the browser's address bar and press Enter. These are internal browser pages, not websites.

| Browser | Address |
| --- | --- |
| Yandex Browser | `browser://extensions` |
| Chrome | `chrome://extensions` |

## Before you install

1. Clone the [current repository](https://github.com/00-Kane/fast-settings-for-youtube) or download it from GitHub (**Code → Download ZIP**); extract the archive to a permanent folder if needed. Do not load the extension directly from a ZIP.
2. Make sure the selected folder directly contains `manifest.json`. If you downloaded the repository, that is the extracted repository root (often named `fast-settings-for-youtube-main`).
3. No build step is needed: the repository root is already the unpacked extension.
4. Do not use the old public `v1.0.1` release: it shows the previous interface without playback speed or quality controls.

## Yandex Browser

1. Open `browser://extensions`.
2. Turn on **Developer mode** / **Режим разработчика**.
3. Click **Load unpacked extension** / **Загрузить распакованное расширение** (the button may read **Загрузить расширение**).
4. Select the folder containing `manifest.json` directly.
5. Pin **Fast Settings for YouTube** from the browser's extensions/puzzle menu.
6. Refresh open YouTube tabs with `F5` or reload them.

## Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select the folder containing `manifest.json` directly.
5. Pin **Fast Settings for YouTube** from the extensions (puzzle) menu.
6. Refresh open YouTube tabs with `F5` or reload them.

## Updating an installed copy

- If the extension is loaded from a cloned repository: update the repository, open the extensions page and click the reload icon on the **Fast Settings for YouTube** card, then refresh open YouTube tabs.
- If it is loaded from an extracted archive: extract the new version into the folder that was loaded (replace the old files), reload the extension card, then refresh open YouTube tabs.
- Keep only one copy of Fast Settings for YouTube enabled. Two unpacked copies can both inject their button into the same YouTube player.
- The version on the extension card should match the release you downloaded.

## If it does not work

- **Error loading the folder:** make sure you selected the folder that directly contains `manifest.json`, not its parent or the ZIP.
- **No button in the player:** check that the extension is enabled, reload its card after updating, then refresh the YouTube tab. The main target is the desktop `www.youtube.com/watch?v=...` page.
- **Button is locked:** this video may not offer a translation into the preferred language; open the funnel to see the actual tracks it offers.

See [README](README.md) for usage, limitations and privacy details.
