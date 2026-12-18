# Chrome Web Store — черновик до добавления скорости (не для загрузки)

> **Статус после версии `1.1.0`.** Этот каталог и поля ниже готовились для `1.0.1`, когда расширение умело только переключать звуковые дорожки. Добавление регулировки скорости делает прежние название, краткое описание, карточку, скриншоты и черновик Test instructions неполными: они не показывают новый контрол и не описывают вторую функцию. Не загружайте их в Chrome Web Store. Код `1.1.0`, тесты и политика конфиденциальности уже обновлены; графику, тексты карточки, название и финальный чек-лист обновим отдельно после этапа дизайна. Архив `dist/youtube-audio-switch-v1.0.1-store.zip` остаётся прежней сборкой без скорости; актуальный кандидат для будущей публикации собирается командой `npm run build:store` как `dist/youtube-audio-switch-v1.1.0-store.zip`.

Здесь лежит прежняя заготовка для карточки Chrome Web Store без результатов живого теста, аккаунта разработчика и готовой иконки. Расширение в магазин **не отправлялось**; GitHub release `v1.0.1` не менялся.

## Что готово

| Что | Где / значение |
| --- | --- |
| Название в манифесте | `Audio Switch — translated audio tracks for YouTube™` — 51 символ из лимита 75 |
| Версия | `1.0.1` |
| Краткое описание из манифеста | `Toggle YouTube's translated audio tracks with one button. Pick from languages this video offers and choose autoplay for new tabs.` — 129 символов из лимита 132 |
| Описание карточки | [listing.en.md](listing.en.md) — основной английский текст; [listing.ru.md](listing.ru.md) — русская локализация по желанию |
| Скриншоты 1280×800 | [01-one-click.png](screenshots/01-one-click.png), [02-real-tracks.png](screenshots/02-real-tracks.png), [03-seven-languages.png](screenshots/03-seven-languages.png) |
| Маленькая промо-плитка 440×280 | [promo-small-440x280.png](promo-small-440x280.png) — необязательна, но помогает заметности |
| Политика конфиденциальности | [PRIVACY.md](../PRIVACY.md) · [PRIVACY.ru.md](../PRIVACY.ru.md); URL для кабинета: `https://github.com/00-Kane/youtube-audio-switch/blob/main/PRIVACY.md` |
| Архив для загрузки | `dist/youtube-audio-switch-v1.0.1-store.zip`; собирается командой `npm run build:store` |
| Homepage / поддержка | `https://github.com/00-Kane/youtube-audio-switch` · `https://github.com/00-Kane/youtube-audio-switch/issues` |

Архив для магазина лежит в игнорируемой `dist/`. В отличие от обычного релизного ZIP он **без верхней папки**: `manifest.json` находится в корне архива. Внутри только рабочие файлы и `THIRD_PARTY_NOTICES.md`, без README, тестов, скриншотов и store-материалов. Обычный `npm run build` по-прежнему собирает архив для ручной установки с папкой `youtube-audio-switch/`.

Проверка: `npm test` — 21 из 21; `npm run build:store` — архив собран и проверен; распакованный store-архив загружен как расширение в Chromium и прошёл `tests/e2e.mjs` — 519 из 519. Это автоматические проверки, а не живой тест YouTube. SHA-256 архива: `E7E67BE77A72A467AE6A79D9D5A79151A4F07949B5CCB656F51F34CFE808BAEB`, размер — 274 745 байт.

Иконка намеренно не менялась. Для магазина пока используется существующая `icons/icon128.png`, 128×128 PNG. Её доработка — отдельный пункт перед финальной отправкой.

## Скриншоты

Все три изображения — 1280×800 PNG без рамок и полей вокруг самого файла. Они собраны из существующих скриншотов продукта: [снимка плеера](../docs/player-youtube.png) и [настроек](../docs/player-settings.jpg). Для магазина сделан редакционный слой с типографикой, звуковыми дорожками, крупным планом панели и списком семи языков; функции и состояние интерфейса не перерисовывались. Промо-плитка — отдельная типографическая композиция 440×280.

1. **01-one-click.png** — главный экран: кнопка в плеере и открытый список дорожек. Заголовок «A different voice, one click away.»
2. **02-real-tracks.png** — крупный план панели `Audio tracks`: оригинал первым, остальные языки в родных названиях. Заголовок «Only the tracks this video really offers.»
3. **03-seven-languages.png** — настройки и семь языков интерфейса. Заголовок «The settings speak your language too.»

Исходники композиций и генератор лежат в [design/](design). После изменения изображений или подписей:

```powershell
node store\design\render.mjs
```

Скрипту нужен установленный Chromium для Playwright; при нестандартном пути задайте `YT_AUDIO_TEST_EXECUTABLE`. Он использует только локальные файлы и не открывает магазин или YouTube.

## Что вписать в кабинет

### Store listing

- **Item name:** `Audio Switch — translated audio tracks for YouTube™`
- **Summary / manifest description:** строка выше из таблицы; отдельно текст не редактируется.
- **Description:** основной текст из [listing.en.md](listing.en.md). Если добавлять русскую локализацию карточки, используйте [listing.ru.md](listing.ru.md); название бренда остаётся `Audio Switch`.
- **Category / Language:** категорию выбрать наиболее близкую к инструментам для YouTube в текущем списке кабинета; основной язык карточки — английский.
- **Store icon:** загрузить `icons/icon128.png` из корня репозитория, пока без изменений.
- **Screenshots:** загрузить три PNG в порядке `01`, `02`, `03` из `store/screenshots/`.
- **Small promo tile:** `store/promo-small-440x280.png`.
- **Homepage URL / Support URL:** значения из таблицы.

### Privacy practices

**Single purpose description:**

> Audio Switch adds audio-track controls to the desktop YouTube player. It lets users see the tracks a video offers, switch between the original and translated tracks, and remember their audio, autoplay, display, and interface preferences.

**Permission justification — `storage`:**

> Stores four user preferences locally: preferred translation language, whether to enable it automatically for new videos, whether to show colorful flags or neutral code badges, and the interface language. No browsing data is stored and no preference is sent off the device.

**Permission justification — `https://www.youtube.com/*` and `https://youtube.com/*`:**

> Required only on YouTube to place Audio Switch controls in the video player, read the audio tracks and current track state that the player exposes, and switch to the track the user selects. This access is necessary for the extension's single purpose and is not used on other sites.

**Remote code:** `No, I am not using remote code.` Вся логика и флаги поставляются внутри архива; сетевых запросов расширение не делает.

**Data usage:** раскрыть локальную обработку данных страницы YouTube (идентификатор видео, названия, коды и состояние доступных аудиодорожек) и локальное хранение предпочтений. Указать единственную цель — элементы управления дорожками и выбранные пользователем настройки; передача разработчику или третьим лицам отсутствует, реклама и продажа отсутствуют. Не выбирать вариант «данные не обрабатываются» только потому, что данные не покидают устройство: по правилам Chrome раскрытие нужно и для локальной обработки. Ответы должны совпадать с [политикой](../PRIVACY.md) и фактическим поведением кода.

**Privacy policy URL:** `https://github.com/00-Kane/youtube-audio-switch/blob/main/PRIVACY.md`.

### Test instructions

Это единственная часть карточки, которую нельзя закончить до живого теста: нужен публичный ролик с несколькими дорожками, проверенный в актуальном YouTube. После теста заменить ссылку в квадратных скобках и вставить черновик:

> No account is required. Audio Switch only works when the video already offers more than one audio track.
>
> 1. Install the extension and open this public desktop YouTube video: [ADD THE TEST VIDEO URL].
> 2. Hover the video. Look just left of the Autoplay control for the Audio Switch button showing a language code, followed by a small arrow.
> 3. Click the audio button. If the video offers the preferred translation, it plays and the button turns red. Click the red button again to restore the original audio.
> 4. Click the arrow to open Audio tracks. The original row is marked Original and comes first; all other rows are real tracks available in this video. Click a row to play that track.
> 5. Click the gear in the Audio tracks panel to open settings. Autoplay, Colorful language flags, and Interface language can be changed there.
>
> If the preferred translation is unavailable for a video, the button is locked by design; the arrow still opens the list of available tracks. Shorts, mobile YouTube, and audio switching during ads are not supported. YouTube must provide multiple audio tracks for the feature to work.

## Перед отправкой

- [ ] Завершить живой тест в Chrome и Яндекс Браузере; если изменится код, поднять версию и пересобрать store-ZIP.
- [ ] Заменить плейсхолдер в Test instructions на проверенное публичное видео.
- [ ] Отдельно обсудить и при необходимости обновить иконку, затем пересобрать архив и обновить изображения, где она используется.
- [ ] Зарегистрировать аккаунт разработчика Chrome Web Store и оплатить разовый взнос.
- [ ] Загрузить `dist/youtube-audio-switch-v1.0.1-store.zip`, заполнить Store listing, Privacy, Distribution и Test instructions.
- [ ] Отправить на проверку. Можно выбрать отложенную публикацию, чтобы карточка не вышла сразу после одобрения.

Расширение не следует отправлять в магазин до завершения ручного теста и решения по иконке. Публикация в Chrome Web Store не гарантирует автоматического появления в каталоге Яндекс Браузера.
