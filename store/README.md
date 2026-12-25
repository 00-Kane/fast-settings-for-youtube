# Fast Settings for YouTube · Chrome Web Store 1.3.0

## Файлы для отправки

Запустите `npm run build:store`. Загружайте **dist/fast-settings-for-youtube-v1.3.0-store.zip** с манифестом в корне. Архив без суффикса `-store` предназначен для ручной установки и содержит дополнительную папку.

Название — Fast Settings for YouTube. Основной язык — английский. Значения краткого описания берутся из `_locales/<локаль>/messages.json`. Описания и изображения ниже загружаются через кабинет отдельно. Интерфейс расширения выбирает язык независимо от локализации карточки.

| Язык | Подробное описание | Скриншоты 1280×800 |
|---|---|---|
| English · en | [Текст](listing.en.md) | [Панель](screenshots/01-controls-in-player.png) · [Дорожки](screenshots/02-audio-tracks.png) |
| Русский · ru | [Текст](listing.ru.md) | [Панель](screenshots/ru/01-controls-in-player.png) · [Дорожки](screenshots/ru/02-audio-tracks.png) |
| Español · es | [Текст](listing.es.md) | [Панель](screenshots/es/01-controls-in-player.png) · [Дорожки](screenshots/es/02-audio-tracks.png) |
| Français · fr | [Текст](listing.fr.md) | [Панель](screenshots/fr/01-controls-in-player.png) · [Дорожки](screenshots/fr/02-audio-tracks.png) |
| Deutsch · de | [Текст](listing.de.md) | [Панель](screenshots/de/01-controls-in-player.png) · [Дорожки](screenshots/de/02-audio-tracks.png) |
| 简体中文 · zh_CN | [Текст](listing.zh.md) | [Панель](screenshots/zh/01-controls-in-player.png) · [Дорожки](screenshots/zh/02-audio-tracks.png) |
| العربية · ar | [Текст](listing.ar.md) | [Панель](screenshots/ar/01-controls-in-player.png) · [Дорожки](screenshots/ar/02-audio-tracks.png) |

- [Значок 128×128](../icons/icon128.png) содержит прозрачные поля в 16 пикселей. Пересборка через `npm run icons`.
- [Промо 440×280](promo-small-440x280.png) общее для семи языков. Команда `node store/design/render.mjs` запускает Chromium с расширением на локальном тестовом плеере и обновляет галерею и промо.
- [Сайт проекта](https://github.com/00-Kane/fast-settings-for-youtube) · [Поддержка](https://github.com/00-Kane/fast-settings-for-youtube/issues) · [Политика](https://github.com/00-Kane/fast-settings-for-youtube/blob/main/PRIVACY.md)

## Privacy practices

**Single purpose**

> Fast Settings gives viewers direct access to playback controls in the desktop YouTube player. Viewers can switch between existing audio tracks, adjust speed, select video quality and save their playback preferences.

**Storage**

> Preferences stay in chrome.storage.local. They include the preferred audio language, automatic track selection, choice of flags or language codes, interface language, speed, three control visibility settings and optional shortcut bindings. Shortcuts are off by default. No keystrokes are logged. The extension does not store browsing history.

**Site access**

> Static content scripts match only https://www.youtube.com/* and https://youtube.com/* to show controls and read or change playback state. This also supports navigation between YouTube pages without a full reload. No separate host permissions are requested.

**Remote code** — No. Все исполняемые файлы находятся в ZIP.

**Data usage** — сообщить об обработке идентификатора видео, доступных дорожек, разрешений, скорости и языковых настроек. Обработка локальная. Расширение не отправляет эти данные на сервер. Ответы должны совпадать с опубликованной политикой. Сверьте [требования к раскрытию данных](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq).

## Test instructions

> No account is required for the basic controls. Open https://www.youtube.com/watch?v=0e3GPea1Tyg in a desktop browser and start playback. Wait for any ad to finish.
>
> 1. Move the pointer over the video. Look for the outlined controls at the bottom right. On narrow players they move above the timeline.
> 2. Open the three-line menu and select Russian if available, or any track marked as a translation. Click the language code to return to the original, then click it again to switch back. Only tracks provided by YouTube are available.
> 3. Hover over the speed value and choose 1.5×. The full control offers 0.05× steps. The normal maximum is 2×. Extended rates up to 3× require a player that offers them.
> 4. Choose 720p if available. Use YouTube's own settings to change to 360p. The extension follows the resolution reported by the player.
> 5. Click the extension icon, then the globe. Change the interface language independently from the preferred audio language.

## Перед публикацией

- [ ] Проверить публичную версию политики. В описании диапазона скорости должна быть указана поддержка 3×.
- [ ] На реальном аккаунте Premium проверить переход 2× → 2,05× → 3×, новый ролик и возврат на 1×. Отдельно проверить Яндекс Браузер, если он заявлен как поддерживаемый.
- [ ] Убедиться, что номер версии выше последнего отправленного в кабинет. Загрузить проверенный ZIP, материалы карточки и заполнить разделы Privacy practices и Distribution.
- [ ] Отправить на модерацию после проверки.
