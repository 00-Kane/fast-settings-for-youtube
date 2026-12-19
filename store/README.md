# Chrome Web Store — Sound & Speed Control for YouTube (версия 1.1.0)

Материалы карточки для версии `1.1.0`: расширение переключает звуковые дорожки и регулирует скорость воспроизведения прямо в нижней панели управления плеером YouTube. В магазин расширение ещё не отправлялось; ниже — актуальные поля, графика и чек-лист перед загрузкой.

## Что готово

| Что | Где / значение |
| --- | --- |
| Название в манифесте | `Sound & Speed Control for YouTube` — 33 символа из лимита 75 |
| Версия | `1.1.0` |
| Краткое описание из манифеста | `Switch audio tracks and adjust playback speed right from YouTube's player control bar. No digging through settings.` — 115 символов из лимита 132 |
| Описание карточки | [listing.en.md](listing.en.md) — основной английский текст; [listing.ru.md](listing.ru.md) — русская локализация |
| Скриншот 1280×800 | [screenshots/01-sound-and-speed.png](screenshots/01-sound-and-speed.png) — один актуальный скриншот с панелью скорости и кнопкой звука |
| Маленькая промо-плитка 440×280 | [promo-small-440x280.png](promo-small-440x280.png) — необязательна, обновлена под новое название |
| Исходный фрагмент интерфейса | [docs/player-controls.png](../docs/player-controls.png) |
| Политика конфиденциальности | [PRIVACY.md](../PRIVACY.md) · [PRIVACY.ru.md](../PRIVACY.ru.md); URL для кабинета: `https://github.com/00-Kane/sound-speed-control-for-youtube/blob/main/PRIVACY.md` |
| Архив для загрузки | `dist/sound-speed-control-for-youtube-v1.1.0-store.zip`; собирается командой `npm run build:store` |
| Homepage / поддержка | `https://github.com/00-Kane/sound-speed-control-for-youtube` · `https://github.com/00-Kane/sound-speed-control-for-youtube/issues` |

Архив для магазина лежит в игнорируемой `dist/`. В отличие от обычного релизного ZIP он **без верхней папки**: `manifest.json` находится в корне архива. Внутри только рабочие файлы и `THIRD_PARTY_NOTICES.md`, без README, тестов, скриншотов и store-материалов. Обычный `npm run build` собирает архив для ручной установки с папкой `sound-speed-control-for-youtube/`.

## Скриншоты и графика

В галерее остался один скриншот — [01-sound-and-speed.png](screenshots/01-sound-and-speed.png), 1280×800, RGB PNG. Он собран вокруг присланного фрагмента нижней панели плеера: в редакционной тёмной рамке показаны реальные элементы расширения `−  1.25×  +` и кнопка звука `RU` перед родными кнопками YouTube. Из исходника [player-controls.png](../docs/player-controls.png) (429×41) обрезана только лишняя строка текста сверху (8 px); сам интерфейс не перерисовывался. Заголовок скриншота — «Change the voice. Fine-tune the pace.», подписи объясняют обе функции.

Прежние три скриншота (`01-one-click.png`, `02-real-tracks.png`, `03-seven-languages.png`) и прежние изображения в `docs/` удалены: они относились к версии без скорости и к старому названию. Промо-плитка [promo-small-440x280.png](promo-small-440x280.png) перерисована под новый бренд.

Исходники композиции и генератор лежат в [design/](design). После изменения изображений или подписей:

```powershell
node store\design\render.mjs
```

Скрипту нужен установленный Chromium для Playwright; при нестандартном пути задайте `YT_AUDIO_TEST_EXECUTABLE`. Он использует только локальные файлы и не открывает магазин или YouTube.

## Что вписать в кабинет

### Store listing

- **Item name:** `Sound & Speed Control for YouTube`
- **Summary / manifest description:** `Switch audio tracks and adjust playback speed right from YouTube's player control bar. No digging through settings.`
- **Description:** основной текст из [listing.en.md](listing.en.md). Для русской локализации карточки используйте [listing.ru.md](listing.ru.md); название бренда остаётся `Sound & Speed Control for YouTube`.
- **Category / Language:** выбрать наиболее близкую к инструментам для YouTube категорию из доступных в кабинете; основной язык карточки — английский.
- **Store icon:** загрузить `icons/icon128.png` из корня репозитория. Иконка осталась прежней; её возможная доработка — отдельный пункт перед отправкой.
- **Screenshots:** загрузить `store/screenshots/01-sound-and-speed.png`. Требование Chrome Web Store — 1280×800 или 640×480; исходный фрагмент 429×41 для галереи не подходит, поэтому в галерею идёт собранный из него скриншот 1280×800.
- **Small promo tile:** `store/promo-small-440x280.png`.
- **Homepage URL / Support URL:** значения из таблицы выше.

### Privacy practices

**Single purpose description:**

> Sound & Speed Control adds audio-track and playback-speed controls to the desktop YouTube player. It lets users see the tracks a video offers, switch between the original and translated tracks, adjust the video's playback speed, and remember their audio, autoplay, display, interface, and speed preferences.

**Permission justification — `storage`:**

> Stores five user preferences locally: preferred translation language, whether to enable it automatically for new videos, whether to show colorful flags or neutral code badges, the interface language, and the playback speed chosen with the extension's speed control. No browsing data is stored and no preference is sent off the device.

**Permission justification — `https://www.youtube.com/*` and `https://youtube.com/*`:**

> Required only on YouTube to place Sound & Speed Control controls in the video player, read the audio tracks, current track state, and playback speed the player exposes, switch to the track the user selects, and adjust playback speed when the user chooses it. This access is necessary for the extension's single purpose and is not used on other sites.

**Remote code:** `No, I am not using remote code.` Вся логика и флаги поставляются внутри архива; сетевых запросов расширение не делает.

**Data usage:** раскрыть локальную обработку данных страницы YouTube (идентификатор видео, названия, коды и состояние доступных аудиодорожек) и локальное хранение предпочтений, включая выбранную скорость. Указать единственную цель — элементы управления дорожками, скоростью и выбранные пользователем настройки; передача разработчику или третьим лицам отсутствует, реклама и продажа отсутствуют. Не выбирать вариант «данные не обрабатываются» только потому, что данные не покидают устройство: по правилам Chrome раскрытие нужно и для локальной обработки. Ответы должны совпадать с [политикой](../PRIVACY.md) и фактическим поведением кода.

**Privacy policy URL:** `https://github.com/00-Kane/sound-speed-control-for-youtube/blob/main/PRIVACY.md`.

### Test instructions

Нужен публичный ролик с несколькими звуковыми дорожками, проверенный в актуальном YouTube. После проверки заменить ссылку в квадратных скобках и вставить черновик:

> No account is required. Playback-speed controls work on regular desktop YouTube videos. Audio switching works only when the video offers more than one audio track.
>
> 1. Install the extension and open this public desktop YouTube video: [ADD THE TEST VIDEO URL].
> 2. Hover the video. In the player's bottom control bar, just left of the Autoplay control, look for a compact speed control reading `− 1× +`, followed by an audio button showing a language code and a small arrow.
> 3. Click `+` or `−` to change playback speed in 0.05× steps within the 0.25×–2× range; no menu opens. Hover the current speed number to reveal preset speeds, then click one to apply it. A chosen speed is remembered for new tabs and videos.
> 4. Click the audio button. If the video offers the preferred translation, it plays and the button outline turns red. Click the red-outlined button again to restore the original audio. Click the arrow to open Audio tracks: the original row is marked Original and comes first; all other rows are real tracks available in this video. Click a row to play that track.
> 5. Click the gear in the Audio tracks panel to open settings. Autoplay, Colorful language flags, and Interface language can be changed there.
>
> If the preferred translation is unavailable for a video, the audio toggle stays locked by design; the arrow still opens the list of available tracks, and speed controls still work. Shorts, mobile YouTube, and audio switching or speed changes during ads are not supported. YouTube must provide multiple audio tracks for audio switching to work.

## Перед отправкой

- [ ] Завершить ручной тест в Chrome и Яндекс Браузере и указать проверенное публичное видео в Test instructions.
- [ ] Отдельно решить, нужно ли менять иконку; если да — пересобрать архив и проверить изображения, где она используется.
- [ ] Собрать актуальный store-архив командой `npm run build:store` и загрузить `dist/sound-speed-control-for-youtube-v1.1.0-store.zip`.
- [ ] Заполнить Store listing, Privacy practices, Distribution и Test instructions по этому файлу.
- [ ] Отправить на проверку. Можно выбрать отложенную публикацию, чтобы карточка не вышла сразу после одобрения.

Публикация в Chrome Web Store не гарантирует автоматического появления в каталоге Яндекс Браузера.
