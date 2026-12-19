# Chrome Web Store — Fast Settings for YouTube (версия 1.1.0)

Материалы для отправки версии `1.1.0`. Расширение добавляет в нижнюю панель управления YouTube один компактный рельс: звуковые дорожки, скорость воспроизведения и (по желанию) качество видео. В магазин расширение ещё не отправлялось; локальная подготовка завершена, ниже — актуальные поля, графика и чек-лист для кабинета разработчика.

## Что готово

| Что | Где / значение |
| --- | --- |
| Название в манифесте | `Fast Settings for YouTube` — 25 символов из лимита 75 |
| Короткое имя | `Fast Settings` |
| Версия | `1.1.0` |
| Summary из манифеста | `Switch audio tracks, playback speed and optional video quality right from YouTube's player control bar. No digging through settings.` — ровно 132 символа из лимита 132. В поле Store listing нужно вставить именно эту строку. |
| Описание карточки | [listing.en.md](listing.en.md) — основной английский текст; [listing.ru.md](listing.ru.md) — русская локализация |
| Иконка магазина | [icons/icon128.png](../icons/icon128.png) |
| Скриншот 1 | [screenshots/01-controls-in-player.png](screenshots/01-controls-in-player.png), 1280×800 PNG: рельс скорости, качества и звука в нижней панели плеера, с меткой «Here» и красной подсветкой |
| Скриншот 2 | [screenshots/02-audio-tracks.png](screenshots/02-audio-tracks.png), 1280×800 PNG: аккордеон «Audio tracks» поверх плеера и список его возможностей |
| Маленькая промо-плитка | [promo-small-440x280.png](promo-small-440x280.png), 440×280 PNG: крупный реальный рельс в тёмной сцене, из текста только название бренда |
| Исходники для галереи | [popup/hero.png](../popup/hero.png) — скриншот рельса в плеере; [docs/player-controls.png](../docs/player-controls.png) — аккордеон в плеере |
| Политика конфиденциальности | [PRIVACY.md](../PRIVACY.md) · [PRIVACY.ru.md](../PRIVACY.ru.md); URL для кабинета: `https://github.com/00-Kane/fast-settings-for-youtube/blob/main/PRIVACY.md` |
| Архив для загрузки | `dist/fast-settings-for-youtube-v1.1.0-store.zip`; собирается командой `npm run build:store` |
| Homepage / поддержка | `https://github.com/00-Kane/fast-settings-for-youtube` · `https://github.com/00-Kane/fast-settings-for-youtube/issues` |

Архив для магазина лежит в игнорируемой `dist/`. В отличие от обычного релизного ZIP он **без верхней папки**: `manifest.json` находится в корне архива. Внутри только рабочие файлы и `THIRD_PARTY_NOTICES.md`, без README, тестов, скриншотов и store-материалов. Обычный `npm run build` собирает архив для ручной установки с папкой `fast-settings-for-youtube/`.

## Скриншоты и графика

В галерее два новых скриншота 1280×800:

1. **01-controls-in-player.png** — реальный вид расширения в нижней панели плеера (без открытого аккордеона и без списка стран). Слева — заголовок о звуке, скорости и качестве; справа — кадр игрока с рельсом `− 1.75× + | 1080p | ✓ RU | воронка`, выделенным красной рамкой, и меткой **Here**. Это тот же кадр, что используется в обновлённом попапе расширения. В кадре переключатель языка интерфейса/список стран не показан.
2. **02-audio-tracks.png** — аккордеон `Audio tracks` крупным планом в контексте плеера: только реальные дорожки, оригинал первым, флаги или коды, автоперевод, выбор языка интерфейса и три иконки видимости. Текст перечисляет актуальные возможности и не упоминает старую стрелку, шестерёнку или красную обводку.

Промо-плитка `promo-small-440x280.png` — визуальная, без рекламного текста и языковой привязки: на тёмном фоне с мягким красным свечением крупно показан настоящий рельс расширения `− 1.75× + | 1080p ⌄ | ✓ RU | воронка`. Из слов осталось только название бренда в шапке; скорость, качество, активный перевод и настройки считываются прямо с виджета. Крупный исходник рельса — [design/promo-widget.png](design/promo-widget.png), снятый с реального расширения в локальном демо-плеере в тройном масштабе. Иконка осталась прежней (`icons/icon128.png`); её замена не требуется для отправки.

Прежний скриншот `01-sound-and-speed.png` с красной обводкой и стрелкой удалён: он относился к интерфейсу до редизайна.

Исходники композиции и генератор лежат в [design/](design). После изменения исходных изображений или подписей:

```powershell
node store\design\render.mjs
```

Скрипту нужен установленный Chromium для Playwright; при нестандартном пути задайте `YT_AUDIO_TEST_EXECUTABLE`. Он использует только локальные файлы и не открывает магазин или YouTube.

## Что вписать в кабинет

### Store listing

- **Item name:** `Fast Settings for YouTube`
- **Summary / manifest description:** `Switch audio tracks, playback speed and optional video quality right from YouTube's player control bar. No digging through settings.`
- **Description:** основной текст из [listing.en.md](listing.en.md). Для русской локализации карточки используйте [listing.ru.md](listing.ru.md); название бренда остаётся `Fast Settings for YouTube`.
- **Category / Language:** выбрать наиболее близкую к инструментам для YouTube категорию из доступных в кабинете; основной язык карточки — английский.
- **Store icon:** загрузить `icons/icon128.png` из корня репозитория.
- **Screenshots:** загрузить оба файла из `store/screenshots/` в указанном порядке: `01-controls-in-player.png`, затем `02-audio-tracks.png` (1280×800, PNG).
- **Small promo tile:** `store/promo-small-440x280.png`.
- **Homepage URL / Support URL:** значения из таблицы выше.
- **Privacy policy URL:** `https://github.com/00-Kane/fast-settings-for-youtube/blob/main/PRIVACY.md`.

### Privacy practices

**Single purpose description:**

> Fast Settings for YouTube adds audio-track, playback-speed, and optional video-quality controls to the desktop YouTube player. It lets users switch between the original audio and translations the video offers, change playback speed and — when the user enables the HD control — choose a quality level the player reports, and remember the user's relevant preferences.

**Permission justification — `storage`:**

> Stores eight preferences locally: preferred translation language, whether to enable it automatically for new videos, whether to show colorful flags or neutral code badges, the interface language, the playback speed chosen with the extension's speed control, and three visibility flags for the speed, quality and sound widgets. No browsing data is stored and no preference is sent off the device.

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
> 2. Hover the video. In the player's bottom control bar, just left of the Autoplay control, look for one compact white-outlined rail showing a speed value such as `− 1× +`, the audio button with a language code, and a funnel button.
> 3. Click `+` or `−` to change playback speed in 0.05× steps within the 0.25×–2× range. Hover the current speed number to reveal eight preset speeds, then click one to apply it. Clicking the number pins the list. A chosen speed is remembered for new tabs and videos.
> 4. Click the audio button. If the video offers the preferred translation, it plays and the wave icon is replaced by a white check beside the language code. Click it again to restore the original audio. Click the funnel button to open Audio tracks: the original row is marked Original and comes first; all other rows are real tracks available in this video. Click a row to play that track. Use the flags/OFF switch in the header to change the row markers.
> 5. In the Audio tracks panel, use the Autoplay translation switch to control automatic switching, the compact interface-language chip to choose one of seven UI languages, and the three icon-only checkboxes at the bottom to show or hide the speed, quality and sound widgets. The panel closes by itself after the pointer leaves it, or with Esc.
> 6. Optional: enable the HD checkbox in the panel and choose a quality from the button that appears between speed and sound. The list contains Auto and the levels the video's player reports.
>
> If the preferred translation is unavailable for a video, the audio toggle shows a gray lock and remains disabled; the funnel still opens the list of available tracks, and speed controls still work. Shorts, mobile YouTube, and audio switching or quality/speed changes during ads are not supported. YouTube must provide multiple audio tracks for audio switching to work.

## Перед отправкой

Локально уже готово: тесты (`npm test`, `npm run test:e2e`), два скриншота 1280×800, промо-плитка 440×280, английский и русский тексты карточки, политика конфиденциальности, manifest description, store-архив. Остались действия, которые нельзя выполнить без аккаунта разработчика и живого YouTube:

- [ ] Провести ручной тест в Chrome и Яндекс Браузере на публичном ролике с несколькими звуковыми дорожками и вставить проверенную ссылку в Test instructions.
- [ ] Загрузить `dist/fast-settings-for-youtube-v1.1.0-store.zip` в Chrome Web Store Developer Dashboard.
- [ ] Заполнить Store listing, Privacy practices, Distribution и Test instructions по этому файлу; загрузить оба скриншота, промо-плитку и иконку.
- [ ] Проверить, что в кабинете указан английский основной язык карточки; при желании добавить русскую локализацию из `listing.ru.md`.
- [ ] Отправить на проверку. Можно выбрать отложенную публикацию, чтобы карточка не вышла сразу после одобрения.

Публикация в Chrome Web Store не гарантирует автоматического появления в каталоге Яндекс Браузера.
