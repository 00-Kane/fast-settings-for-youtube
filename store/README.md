# Chrome Web Store — Fast Settings for YouTube (версия 1.2.0)

Материалы для версии `1.2.0`. Перед отправкой проверьте расширение на реальном видео по чек-листу ниже.

## Что готово

| Что | Где / значение |
| --- | --- |
| Название в манифесте | `Fast Settings for YouTube` — 25 символов из лимита 75 |
| Короткое имя | `Fast Settings` |
| Версия | `1.2.0` |
| Summary из манифеста | `Switch audio tracks, playback speed and video quality right from YouTube's player control bar. No digging through settings.`. В поле Store listing нужно вставить именно эту строку. |
| Описание карточки | [listing.en.md](listing.en.md) — основной английский текст; [listing.ru.md](listing.ru.md) — русская локализация |
| Иконка магазина | [icons/icon128.png](../icons/icon128.png) |
| Скриншот 1 | [screenshots/01-controls-in-player.png](screenshots/01-controls-in-player.png), 1280×800 PNG: панель скорости, качества и звука в нижней панели плеера, с меткой «Here» и красной подсветкой |
| Скриншот 2 | [screenshots/02-audio-tracks.png](screenshots/02-audio-tracks.png), 1280×800 PNG: меню «Audio tracks» поверх плеера и список его возможностей |
| Маленькая промо-плитка | [promo-small-440x280.png](promo-small-440x280.png), 440×280 PNG: крупный реальный рельс в тёмной сцене, из текста только название бренда |
| Исходники для галереи | [popup/hero.png](../popup/hero.png) — снимок панели в плеере; [docs/player-controls.png](../docs/player-controls.png) — меню в плеере |
| Политика конфиденциальности | [PRIVACY.md](../PRIVACY.md) · [PRIVACY.ru.md](../PRIVACY.ru.md); URL для кабинета: `https://github.com/00-Kane/fast-settings-for-youtube/blob/main/PRIVACY.md` |
| Архив для загрузки | `dist/fast-settings-for-youtube-v1.2.0-store.zip`; собирается командой `npm run build:store` |
| Homepage / поддержка | `https://github.com/00-Kane/fast-settings-for-youtube` · `https://github.com/00-Kane/fast-settings-for-youtube/issues` |

Архив для магазина лежит в игнорируемой `dist/`. В отличие от обычного релизного ZIP он **без верхней папки**: `manifest.json` находится в корне архива. Внутри только рабочие файлы и `THIRD_PARTY_NOTICES.md`, без README, тестов, скриншотов и store-материалов. Обычный `npm run build` собирает архив для ручной установки с папкой `fast-settings-for-youtube/`.

## Скриншоты и графика

На первом скриншоте выделена панель под видео, на втором открыто меню звуковых дорожек. На промо-плитке показаны скорость, качество, активная озвучка и кнопка меню. [Снимок панели](design/promo-widget.png) сделан в локальном тестовом плеере с тройной плотностью пикселей.

Исходники композиции и генератор лежат в [design/](design). После изменения исходных изображений или подписей:

```powershell
node store\design\render.mjs
```

Скрипту нужен установленный Chromium для Playwright; при нестандартном пути задайте `YT_AUDIO_TEST_EXECUTABLE`. Он использует только локальные файлы и не открывает магазин или YouTube.

## Что вписать в кабинет

### Store listing

- **Item name:** `Fast Settings for YouTube`
- **Summary / manifest description:** `Switch audio tracks, playback speed and video quality right from YouTube's player control bar. No digging through settings.`
- **Description:** основной текст из [listing.en.md](listing.en.md). Для русской локализации карточки используйте [listing.ru.md](listing.ru.md); название бренда остаётся `Fast Settings for YouTube`.
- **Category / Language:** выбрать наиболее близкую к инструментам для YouTube категорию из доступных в кабинете; основной язык карточки — английский.
- **Store icon:** загрузить `icons/icon128.png` из корня репозитория.
- **Screenshots:** загрузить оба файла из `store/screenshots/` в указанном порядке: `01-controls-in-player.png`, затем `02-audio-tracks.png` (1280×800, PNG).
- **Small promo tile:** `store/promo-small-440x280.png`.
- **Homepage URL / Support URL:** значения из таблицы выше.
- **Privacy policy URL:** `https://github.com/00-Kane/fast-settings-for-youtube/blob/main/PRIVACY.md`.

### Privacy practices

**Single purpose description:**

> Fast Settings for YouTube adds audio-track, playback-speed, and video-quality controls to the desktop YouTube player. It lets users switch between the original audio and translations the video offers, change playback speed and choose a quality level the player reports, and remember the user's relevant preferences.

**Permission justification — `storage`:**

> Stores eight preferences locally: preferred translation language, whether to enable it automatically for new videos, a legacy choice of colorful flags or neutral code badges, the interface language, the playback speed chosen with the extension's speed control, and three visibility flags for the speed, quality and sound widgets. No browsing data is stored and no preference is sent off the device.

**Permission justification — `https://www.youtube.com/*` and `https://youtube.com/*`:**

> Required only on YouTube to place Fast Settings for YouTube controls in the video player, read the audio tracks, current track state, current playback speed, and the quality levels and current quality the player exposes. It switches to the audio track or quality the user selects and adjusts playback speed when the user chooses it. This access is necessary for the extension's single purpose and is not used on other sites.

**Remote code:** `No, I am not using remote code.` Вся логика и флаги поставляются внутри архива; сетевых запросов расширение не делает.

**Data usage:** раскрыть локальную обработку данных страницы YouTube (идентификатор видео, названия, коды и состояние доступных аудиодорожек; доступные уровни качества и текущее качество; текущая скорость воспроизведения) и локальное хранение предпочтений, включая скорость и флаги видимости. Указать единственную цель — элементы управления дорожками, скоростью, качеством и выбранные пользователем настройки; передача разработчику или третьим лицам отсутствует, реклама и продажа отсутствуют. Не выбирать вариант «данные не обрабатываются» только потому, что данные не покидают устройство: по правилам Chrome раскрытие нужно и для локальной обработки. Ответы должны совпадать с [политикой](../PRIVACY.md) и фактическим поведением кода.

**Privacy policy URL:** `https://github.com/00-Kane/fast-settings-for-youtube/blob/main/PRIVACY.md`.

### Test instructions

Нужен публичный ролик с несколькими звуковыми дорожками, проверенный в актуальном YouTube. После проверки заменить ссылку в квадратных скобках и вставить черновик:

> No account is required. Playback speed controls work on regular desktop YouTube videos. Audio switching works only when the video offers more than one audio track.
>
> 1. Install the extension and open this public desktop YouTube video: [ADD THE TEST VIDEO URL].
> 2. Hover the video. In the player's bottom control bar, just left of the Autoplay control, look for one compact white-outlined rail showing a speed value such as `− 1× +`, the current quality, the audio button with a language code, and a funnel button.
> 3. Click `+` or `−` to change playback speed in 0.05× steps within the 0.25×–2× range. Hover the current speed number to reveal eight preset speeds, then click one to apply it. Clicking the number pins the list. A chosen speed is remembered for new tabs and videos.
> 4. Click the audio button to toggle the preferred translation for this video only. Open the three-line menu to choose a different translation. The original and preferred tracks appear first when available.
> 5. Enable Auto-translate new videos and play another video with the same translation. Use the three labeled checkboxes to hide or restore individual controls. Click the extension icon and the globe to change the UI or audio language.
> 6. Choose a quality between speed and audio. The list contains Auto and the levels reported by the player.
>
> If the preferred translation is unavailable for a video, the audio toggle shows a gray lock and remains disabled; the funnel still opens the list of available tracks, and speed controls still work. Shorts, mobile YouTube, and audio switching or quality/speed changes during ads are not supported. YouTube must provide multiple audio tracks for audio switching to work.

## Перед отправкой

Локально уже готово: тесты (`npm test`, `npm run test:e2e`), два скриншота 1280×800, промо-плитка 440×280, английский и русский тексты карточки, политика конфиденциальности, manifest description, store-архив. Остались действия, которые нельзя выполнить без аккаунта разработчика и живого YouTube:

- [ ] Провести ручной тест в Chrome и Яндекс Браузере на публичном ролике с несколькими звуковыми дорожками и вставить проверенную ссылку в Test instructions.
- [ ] Загрузить `dist/fast-settings-for-youtube-v1.2.0-store.zip` в Chrome Web Store Developer Dashboard.
- [ ] Заполнить Store listing, Privacy practices, Distribution и Test instructions по этому файлу; загрузить оба скриншота, промо-плитку и иконку.
- [ ] Проверить, что в кабинете указан английский основной язык карточки; при желании добавить русскую локализацию из `listing.ru.md`.
- [ ] Отправить на проверку. Можно выбрать отложенную публикацию, чтобы карточка не вышла сразу после одобрения.

Публикация в Chrome Web Store не гарантирует автоматического появления в каталоге Яндекс Браузера.
