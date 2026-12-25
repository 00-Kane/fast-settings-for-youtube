import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const LANGS = require('../shared/languages.js');
const CORE = require('../shared/core.js');
const I18N = require('../shared/i18n.js');

test('shortcuts require opt-in, match physical keys and leave other modifiers alone', () => {
  const world = {};
  runInNewContext(readFileSync(new URL('../shared/hotkeys.js', import.meta.url), 'utf8'), world);
  const { match, resolve, label } = world.YASHotkeys;
  const event = { altKey: true, key: 'ф', code: 'KeyA', getModifierState: () => false };
  assert.equal(match(resolve(), event), undefined);
  assert.equal(match(resolve({ enabled: 'true' }), event), undefined);
  const config = resolve({ enabled: true });
  assert.equal(match(config, event), 'audio');
  for (const patch of [{ altKey: false }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true },
    { getModifierState: name => name === 'AltGraph' }, { isComposing: true }, { defaultPrevented: true }]) {
    assert.equal(match(config, { ...event, ...patch }), undefined);
  }
  const custom = resolve({ enabled: true, keys: { audio: null, quality: 'KeyF', faster: 'KeyH' } });
  assert.equal(match(custom, event), undefined);
  assert.equal(match(custom, { ...event, code: 'KeyF' }), undefined);
  assert.equal(match(custom, { ...event, code: 'KeyH' }), 'faster');
  assert.equal(label(custom.keys.slower), ',');
});

test('store metadata covers each UI locale and access is limited to the YouTube scripts', () => {
  const manifest = require('../manifest.json');
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.commands, undefined);
  assert.equal(manifest.default_locale, 'en');
  for (const script of manifest.content_scripts) {
    assert.deepEqual(script.matches, ['https://www.youtube.com/*', 'https://youtube.com/*']);
  }
  for (const { code } of I18N.UI_LANGUAGES) {
    const locale = code === 'zh' ? 'zh_CN' : code;
    const messages = require(`../_locales/${locale}/messages.json`);
    const summary = messages.extensionDescription.message;
    assert.ok(summary.length && summary.length <= 132, locale);
    assert.equal(manifest.description, '__MSG_extensionDescription__');
    const copy = readFileSync(new URL(`../store/listing.${code}.md`, import.meta.url), 'utf8');
    assert.ok(copy.trim().length > 100 && copy.trim().length <= 16000);
  }
});

test('extended playback stops at 3× and ordinary playback stops at 2×', () => {
  assert.equal(CORE.stepPlaybackRate(2, 1, 3), 2.05);
  assert.equal(CORE.stepPlaybackRate(2.95, 1, 3), 3);
  assert.equal(CORE.stepPlaybackRate(3, 1, 3), 3);
  assert.equal(CORE.stepPlaybackRate(3, -1, 3), 2.95);
  assert.equal(CORE.normalizePlaybackRate(3), 2);
  assert.equal(CORE.normalizePlaybackRate(4, 1, 3), 3);
});

test('isolated locale resolver follows the system, manual choices and UI fallback', () => {
  const source = readFileSync(new URL('../shared/preferences.js', import.meta.url), 'utf8');
  for (const locale of ['ru-RU', 'de-AT', 'es-MX', 'fr-FR', 'en-US', 'ar-EG', 'zh-TW', 'zh-CN', 'ja-JP', 'nb-NO']) {
    const world = {
      chrome: { i18n: { getUILanguage: () => 'en' } },
      Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ locale }) }) },
      navigator: { languages: [locale], language: locale },
    };
    runInNewContext(source, world);
    const { resolve } = world.YASPreferences;
    assert.equal(resolve().audio, LANGS.getDefaultLanguage(locale));
    assert.equal(resolve().ui, I18N.normalize(locale));
    assert.equal(resolve({ uiLanguage: 'ru' }).audio, resolve().audio);
    assert.equal(resolve({ preferredLanguage: 'es-419' }).audio, 'es-419');
    assert.equal(resolve({ preferredLanguage: 'auto' }).audio, resolve().audio);
  }
});

const track = (id, name, extra = {}) => ({
  id,
  name,
  isDefault: false,
  isAutoDubbed: false,
  ...extra,
});

test('LANGUAGES: unique codes, native names, English names, flags and short codes', () => {
  const codes = LANGS.LANGUAGES.map((language) => language.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const language of LANGS.LANGUAGES) {
    assert.match(language.code, /^[a-z]{2,3}(?:-[a-z0-9]+)?$/);
    assert.ok(language.name.length > 1, language.code);
    assert.ok(language.nativeName.length > 1, language.code);
    assert.match(language.flag, /^[a-z]{2}$/, language.code);
    assert.ok(language.short.length >= 2 && language.short.length <= 3, language.code);
  }
  assert.ok(codes.includes('ru'));
  assert.ok(codes.includes('en'));
  assert.ok(codes.includes('zh-hans'));
  assert.ok(codes.includes('zh-hant'));
  assert.equal(LANGS.getLanguageInfo('ru').nativeName, 'Русский');
  assert.equal(LANGS.getLanguageInfo('de').nativeName, 'Deutsch');
  assert.equal(LANGS.getLanguageInfo('zh-Hans').nativeName, '简体中文');
  assert.equal(LANGS.getLanguageInfo('zh-Hant').nativeName, '繁體中文');
  assert.equal(LANGS.getLanguageInfo('ja').nativeName, '日本語');
  assert.equal(LANGS.getLanguageInfo('ru').name, 'Russian');
  assert.equal(LANGS.getLanguageInfo('ru').flag, 'ru');
  assert.equal(LANGS.getLanguageInfo('zh-Hans').flag, 'cn');
  assert.equal(LANGS.getLanguageInfo('zh-Hant').flag, 'tw');
});

test('getDefaultLanguage: берёт язык браузера и корректно сворачивает регион', () => {
  assert.equal(LANGS.getDefaultLanguage('ru-RU'), 'ru');
  assert.equal(LANGS.getDefaultLanguage('en-US'), 'en');
  assert.equal(LANGS.getDefaultLanguage('de_DE'), 'de');
  assert.equal(LANGS.getDefaultLanguage('pt-BR'), 'pt');
  assert.equal(LANGS.getDefaultLanguage('zh-CN'), 'zh-hans');
  assert.equal(LANGS.getDefaultLanguage('zh-SG'), 'zh-hans');
  assert.equal(LANGS.getDefaultLanguage('zh-TW'), 'zh-hant');
  assert.equal(LANGS.getDefaultLanguage('zh-HK'), 'zh-hant');
  assert.equal(LANGS.getDefaultLanguage('in-ID'), 'id');
  assert.equal(LANGS.getDefaultLanguage('iw-IL'), 'he');
  assert.equal(LANGS.getDefaultLanguage('tt-RU'), 'tt');
  assert.equal(LANGS.getDefaultLanguage(''), 'en');
});

test('getLanguageInfo: known languages and dynamic fallback for unknown ones', () => {
  assert.deepEqual(
    (({ code, name, nativeName, short, flag }) => ({ code, name, nativeName, short, flag }))(LANGS.getLanguageInfo('ru')),
    { code: 'ru', name: 'Russian', nativeName: 'Русский', short: 'RU', flag: 'ru' }
  );
  assert.equal(LANGS.getLanguageInfo('zh-Hant').name, 'Chinese (Traditional)');
  assert.equal(LANGS.getLanguageInfo('zh-Hant').nativeName, '繁體中文');
  const unknown = LANGS.getLanguageInfo('tt');
  assert.equal(unknown.code, 'tt');
  assert.equal(unknown.short, 'TT');
  assert.equal(unknown.name, 'Tatar');
  assert.ok(unknown.name.length >= 2);
  assert.ok(unknown.nativeName.length >= 2);
  assert.equal(unknown.flag, '_generic');
});

test('getLanguageInfo: native and English names with region, regional flags', () => {
  const us = LANGS.getLanguageInfo('en-US');
  assert.equal(us.name, 'English (United States)');
  assert.equal(us.nativeName, 'English (United States)');
  assert.equal(us.short, 'EN');
  assert.equal(us.flag, 'us');

  const br = LANGS.getLanguageInfo('pt-BR');
  assert.equal(br.name, 'Portuguese (Brazil)');
  assert.equal(br.nativeName, 'Português (Brasil)');
  assert.equal(br.short, 'PT');
  assert.equal(br.flag, 'br');

  const latam = LANGS.getLanguageInfo('es-419');
  assert.equal(latam.name, 'Spanish (Latin America)');
  assert.equal(latam.nativeName, 'Español (Latinoamérica)');
  assert.equal(latam.flag, 'mx');

  const traditional = LANGS.getLanguageInfo('zh-TW');
  assert.equal(traditional.name, 'Chinese (Traditional)');
  assert.equal(traditional.nativeName, '繁體中文');
  assert.equal(traditional.flag, 'tw');
});

test('getDisplayName: interface-language names for sentences, with English and Russian coverage', () => {
  assert.equal(LANGS.getDisplayName('ru', 'en'), 'Russian');
  assert.equal(LANGS.getDisplayName('de', 'en'), 'German');
  assert.equal(LANGS.getDisplayName('ru', 'ru'), 'Русский');
  assert.equal(LANGS.getDisplayName('de', 'ru'), 'Немецкий');
  assert.equal(LANGS.getDisplayName('zh-hans', 'ru'), 'Китайский (упрощённый)');
  assert.equal(LANGS.getDisplayName('zh-hant', 'ru'), 'Китайский (традиционный)');
  assert.ok(LANGS.getDisplayName('uk', 'ru').length > 2);
  // Native picker labels themselves are never translated by this helper.
  assert.equal(LANGS.getLanguageInfo('de').nativeName, 'Deutsch');
});

test('i18n: seven interface languages cover the same keys and placeholders; English is the default', () => {
  assert.equal(I18N.DEFAULT, 'en');
  assert.deepEqual([...I18N.SUPPORTED], ['en', 'ru', 'es', 'fr', 'de', 'zh', 'ar']);
  assert.deepEqual(I18N.UI_LANGUAGES.map((item) => item.code), [...I18N.SUPPORTED]);
  assert.deepEqual(I18N.UI_LANGUAGES.map((item) => item.label), ['English', 'Русский', 'Español', 'Français', 'Deutsch', '简体中文', 'العربية']);
  assert.equal(I18N.normalize(undefined), 'en');
  assert.equal(I18N.normalize('xx'), 'en');
  assert.equal(I18N.normalize('ru-RU'), 'ru');
  assert.equal(I18N.normalize('es-MX'), 'es');
  assert.equal(I18N.normalize('zh-CN'), 'zh');
  assert.equal(I18N.normalize('ar-EG'), 'ar');
  const enKeys = Object.keys(I18N.DICTIONARIES.en).sort();
  assert.equal(enKeys.length, 163);
  assert.equal(I18N.translate('ru', 'keys.title'), 'Горячие клавиши');
  assert.equal(I18N.translate('ru', 'page.settings.autoplay.title'), 'Автоперевод новых видео');
  for (const code of I18N.SUPPORTED) {
    assert.deepEqual(Object.keys(I18N.DICTIONARIES[code]).sort(), enKeys, `${code} keys`);
  }
  for (const key of enKeys) {
    const enText = I18N.DICTIONARIES.en[key];
    assert.ok(enText.length > 0, key);
    const enSlots = [...enText.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    for (const code of I18N.SUPPORTED) {
      const text = I18N.DICTIONARIES[code][key];
      assert.ok(text.length > 0, `${code} ${key}`);
      const slots = [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
      assert.deepEqual(slots, enSlots, `${code} ${key}`);
    }
  }
  assert.equal(I18N.translate('en', 'page.panel.title.languages'), 'Audio tracks');
  assert.equal(I18N.translate('ru', 'page.panel.title.languages'), 'Звуковые дорожки');
  assert.equal(I18N.translate('ru', 'page.panel.title.settings'), 'Настройки');
  assert.equal(I18N.translate('ru', 'page.tooltip.available', { name: 'русский' }), 'Включить перевод — русский');
  assert.equal(I18N.translate('en', 'popup.active.title'), 'Translation is on');
  assert.equal(I18N.translate('ru', 'popup.active.title'), 'Перевод включён');
  assert.equal(I18N.translate('es', 'page.panel.title.settings'), 'Ajustes');
  assert.equal(I18N.translate('fr', 'page.panel.title.settings'), 'Paramètres');
  assert.equal(I18N.translate('de', 'page.panel.title.settings'), 'Einstellungen');
  assert.equal(I18N.translate('zh', 'page.panel.title.settings'), '设置');
  assert.equal(I18N.translate('ar', 'page.panel.title.settings'), 'الإعدادات');
  assert.equal(I18N.translate('en', 'page.speed.toggle', { rate: '1.25×' }), 'Playback speed 1.25×. Choose a speed.');
  assert.equal(I18N.translate('ru', 'page.speed.increase', { rate: '1.5×' }), 'Повысить скорость воспроизведения до 1.5×');
  assert.equal(I18N.translate('es-ES', 'popup.active.title'), 'La traducción está activa');
  assert.equal(I18N.translate('unknown', 'popup.active.title'), 'Translation is on');
  assert.equal(I18N.translate('ru', 'missing.key'), 'missing.key');
  assert.equal(I18N.translate('en', 'page.settings.autoplay.sub', { lang: 'Spanish' }), 'On new videos · Spanish');
  assert.equal(I18N.translate('ru', 'page.quality.auto'), 'Авто');
  assert.equal(I18N.translate('ar', 'page.style.codes'), 'إظهار رموز الأحرف اللاتينية');
  assert.equal(I18N.translate('ru', 'popup.simple.where'), 'Где искать');
  assert.equal(I18N.translate('en', 'popup.simple.title'), 'Sound, speed and quality — right in the player');
});

test('normalizeTrackIdToCode: вытаскивает язык из id дорожек YouTube', () => {
  assert.equal(CORE.normalizeTrackIdToCode('ru.3'), 'ru');
  assert.equal(CORE.normalizeTrackIdToCode('en-US.4'), 'en-us');
  assert.equal(CORE.normalizeTrackIdToCode('zh-Hans.2'), 'zh-hans');
  assert.equal(CORE.normalizeTrackIdToCode('es-419.1'), 'es-419');
  assert.equal(CORE.normalizeTrackIdToCode('fil.3'), 'fil');
  assert.equal(CORE.normalizeTrackIdToCode('en.4-drc'), 'en');
  assert.equal(CORE.normalizeTrackIdToCode(''), '');
  assert.equal(CORE.normalizeTrackIdToCode(null), '');
  assert.equal(CORE.normalizeTrackIdToCode('не язык'), '');
});

test('normalizeTracks: чистит данные, убирает дубли и не падает на мусоре', () => {
  const result = CORE.normalizeTracks([
    track('en-US.4', 'English (US) original', { isDefault: true }),
    track('ru.3', 'Русский', { isAutoDubbed: true }),
    track('ru.3', 'Дубль'),
    track('', 'Пустой id'),
    track('без кода', 'Непонятно'),
    null,
    track('de.3', '   '),
  ]);
  assert.deepEqual(result.map((item) => item.id), ['en-US.4', 'ru.3', 'de.3']);
  assert.equal(result[0].code, 'en-us');
  assert.equal(result[0].isOriginal, true);
  assert.equal(result[1].isAutoDubbed, true);
  assert.equal(result[1].isOriginal, false);
  assert.equal(result[2].name, 'de.3');
});

test('pickTargetTrack: находит русский дубляж среди нескольких дорожек', () => {
  const tracks = CORE.normalizeTracks([
    track('en-US.4', 'English (US) original', { isDefault: true }),
    track('ru.3', 'Русский', { isAutoDubbed: true }),
    track('de.3', 'Deutsch', { isAutoDubbed: true }),
  ]);
  assert.equal(CORE.pickTargetTrack(tracks, 'ru').id, 'ru.3');
  assert.equal(CORE.pickTargetTrack(tracks, 'DE').id, 'de.3');
  assert.equal(CORE.pickTargetTrack(tracks, 'ja'), null);
});

test('pickTargetTrack: нет перевода — null, оригинальная дорожка не подменяет перевод', () => {
  const tracks = CORE.normalizeTracks([
    track('en-US.4', 'English (US) original', { isDefault: true }),
    track('es-419.3', 'Español (Latinoamérica)', { isAutoDubbed: true }),
  ]);
  assert.equal(CORE.pickTargetTrack(tracks, 'fr'), null);
  assert.equal(CORE.pickTargetTrack(tracks, 'ru'), null);
  assert.equal(CORE.pickTargetTrack([], 'ru'), null);
  assert.equal(CORE.pickTargetTrack(null, 'ru'), null);
});

test('pickTargetTrack: нейтральный язык выбирает оригинал, региональный — точный вариант', () => {
  const english = CORE.normalizeTracks([
    track('en-GB.3', 'English (UK)', { isAutoDubbed: true }),
    track('en-US.4', 'English (US) original', { isDefault: true }),
  ]);
  assert.equal(CORE.pickTargetTrack(english, 'en').id, 'en-US.4');
  assert.equal(CORE.pickTargetTrack(english, 'en-gb').id, 'en-GB.3');

  const portuguese = CORE.normalizeTracks([
    track('pt-PT.3', 'Português (Portugal)', { isAutoDubbed: true }),
    track('pt-BR.3', 'Português (Brasil)', { isAutoDubbed: true }),
  ]);
  assert.equal(CORE.pickTargetTrack(portuguese, 'pt-br').id, 'pt-BR.3');
  assert.equal(CORE.pickTargetTrack(portuguese, 'pt-pt').id, 'pt-PT.3');
  assert.equal(CORE.pickTargetTrack(portuguese, 'pt').id, 'pt-PT.3');
});

test('pickTargetTrack: дорожка без региона подходит носителю регионального варианта', () => {
  const tracks = CORE.normalizeTracks([
    track('ru.3', 'Русский', { isAutoDubbed: true }),
    track('en.4', 'English original', { isDefault: true }),
  ]);
  assert.equal(CORE.pickTargetTrack(tracks, 'ru-RU').id, 'ru.3');
  assert.equal(CORE.pickTargetTrack(tracks, 'en-US').id, 'en.4');
});

test('pickTargetTrack: упрощённый и традиционный китайский не подменяют друг друга', () => {
  const traditionalOnly = CORE.normalizeTracks([
    track('en.4', 'English original', { isDefault: true }),
    track('zh-Hant.3', '中文（繁體）', { isAutoDubbed: true }),
  ]);
  assert.equal(CORE.pickTargetTrack(traditionalOnly, 'zh-hans'), null);
  assert.equal(CORE.pickTargetTrack(traditionalOnly, 'zh-hant').id, 'zh-Hant.3');

  const both = CORE.normalizeTracks([
    track('zh-Hant.3', '中文（繁體）', { isAutoDubbed: true }),
    track('zh-Hans.3', '中文（简体）', { isAutoDubbed: true }),
  ]);
  assert.equal(CORE.pickTargetTrack(both, 'zh-hans').id, 'zh-Hans.3');
  assert.equal(CORE.pickTargetTrack(both, 'zh-hant').id, 'zh-Hant.3');

  const genericOnly = CORE.normalizeTracks([track('zh.3', '中文', { isAutoDubbed: true })]);
  assert.equal(CORE.pickTargetTrack(genericOnly, 'zh-hans').id, 'zh.3');
  assert.equal(CORE.pickTargetTrack(genericOnly, 'zh-hant').id, 'zh.3');
});

test('scoreTrack: дорожка другого языка получает -Infinity', () => {
  const original = { id: 'en-US.4', code: 'en-us', isOriginal: true };
  assert.equal(CORE.scoreTrack(original, 'ru'), -Infinity);
  assert.ok(CORE.scoreTrack(original, 'en') > 0);
});

test('pickTranslationTrack: оригинальная дорожка не считается переводом', () => {
  const tracks = CORE.normalizeTracks([
    track('en-US.4', 'English (US) original', { isDefault: true }),
    track('en-GB.3', 'English (UK)', { isAutoDubbed: true }),
    track('ru.3', 'Русский', { isAutoDubbed: true }),
  ]);
  assert.equal(CORE.pickTranslationTrack(tracks, 'ru').id, 'ru.3');
  assert.equal(CORE.pickTranslationTrack(tracks, 'en').id, 'en-GB.3');
  assert.equal(CORE.pickTranslationTrack(tracks, 'en-US').id, 'en-GB.3');
  assert.equal(CORE.pickTranslationTrack(tracks, 'fr'), null);
});

test('pickTranslationTrack: если переводов нет, возвращает null', () => {
  const originalOnly = CORE.normalizeTracks([
    track('ru.4', 'Русский (оригинал)', { isDefault: true }),
  ]);
  assert.equal(CORE.pickTranslationTrack(originalOnly, 'ru'), null);
  assert.equal(CORE.pickTranslationTrack([], 'ru'), null);
  assert.equal(CORE.pickTranslationTrack(null, 'ru'), null);
});

test('pickOriginalTrack: находит оригинал по флагу, названию или старому id .4', () => {
  const flagged = CORE.normalizeTracks([
    track('ru.3', 'Русский', { isAutoDubbed: true }),
    track('en-US.4', 'English (US) original', { isDefault: true }),
  ]);
  assert.equal(CORE.pickOriginalTrack(flagged).id, 'en-US.4');

  const byName = CORE.normalizeTracks([
    track('fr.3', 'Français', { isAutoDubbed: true }),
    track('de.3', 'Deutsch (Original)'),
  ]);
  assert.equal(CORE.pickOriginalTrack(byName).id, 'de.3');

  const byLegacyId = CORE.normalizeTracks([
    track('es.3', 'Español', { isAutoDubbed: true }),
    track('en.4', 'English'),
  ]);
  assert.equal(CORE.pickOriginalTrack(byLegacyId).id, 'en.4');
  assert.equal(CORE.pickOriginalTrack([]), null);
});

test('splitTracksOriginalFirst: original first, then every remaining player track in order', () => {
  const tracks = CORE.normalizeTracks([
    track('de.3', 'Deutsch', { isAutoDubbed: true }),
    track('en-US.4', 'English (US) original', { isDefault: true }),
    track('ja.3', '日本語', { isAutoDubbed: true }),
  ]);
  const groups = CORE.splitTracksOriginalFirst(tracks, 'en-US.4');
  assert.deepEqual(groups.original.map((item) => item.id), ['en-US.4']);
  assert.deepEqual(groups.translations.map((item) => item.id), ['de.3', 'ja.3']);
  assert.equal(groups.original.length + groups.translations.length, tracks.length);

  const flagged = CORE.normalizeTracks([
    track('ru.3', 'Русский', { isAutoDubbed: true }),
    track('es-419.4', 'Español (Latinoamérica) original', { isDefault: true }),
  ]);
  const byFlag = CORE.splitTracksOriginalFirst(flagged, '');
  assert.deepEqual(byFlag.original.map((item) => item.id), ['es-419.4']);
  assert.deepEqual(byFlag.translations.map((item) => item.id), ['ru.3']);

  // No catalog languages are invented: one original track yields one row.
  const single = CORE.splitTracksOriginalFirst(
    CORE.normalizeTracks([track('en.4', 'English original', { isDefault: true })]),
    'en.4'
  );
  assert.equal(single.original.length, 1);
  assert.equal(single.translations.length, 0);
});

test('isOriginalTrackLabel: detects YouTube original labels in English, Russian and other UI languages', () => {
  for (const label of [
    'English (US) original',
    'Английский (США) оригинал',
    'English (US) Original',
    'Deutsch (Original)',
    'Español (España) original',
    '日本語（オリジナル）',
    '中文（原聲）',
  ]) {
    assert.equal(CORE.isOriginalTrackLabel(label), true, label);
  }
  for (const label of ['Русский', 'Deutsch', 'English (US)', 'Українська', '', null, undefined]) {
    assert.equal(CORE.isOriginalTrackLabel(label), false, String(label));
  }
});

test('regression: isDefault on the selected Russian dub never makes it the original track', () => {
  const tracks = CORE.normalizeTracks([
    track('ru.3', 'Русский', { isDefault: true, isAutoDubbed: true }),
    track('en-US.4', 'English (US) original', { isDefault: false, isAutoDubbed: false }),
    track('de.3', 'Deutsch', { isAutoDubbed: true }),
  ]);
  assert.deepEqual(tracks.map((item) => [item.id, item.isOriginal]), [
    ['ru.3', false],
    ['en-US.4', true],
    ['de.3', false],
  ]);
  assert.equal(CORE.pickOriginalTrack(tracks).id, 'en-US.4');
  assert.equal(CORE.pickTranslationTrack(tracks, 'ru').id, 'ru.3');
  assert.equal(CORE.pickTranslationTrack(tracks, 'en'), null);
  const groups = CORE.splitTracksOriginalFirst(tracks, '');
  assert.deepEqual(groups.original.map((item) => item.id), ['en-US.4']);
  assert.deepEqual(groups.translations.map((item) => item.id), ['ru.3', 'de.3']);
});

test('regression: localized original label wins over isDefault on a Russian UI', () => {
  const tracks = CORE.normalizeTracks([
    track('ru.3', 'Русский', { isDefault: true, isAutoDubbed: true }),
    track('en-US.4', 'Английский (США) оригинал', { isDefault: false }),
  ]);
  assert.equal(CORE.pickOriginalTrack(tracks).id, 'en-US.4');
  assert.equal(CORE.pickTranslationTrack(tracks, 'ru').id, 'ru.3');
  assert.equal(tracks.find((item) => item.id === 'ru.3').isOriginal, false);
});

test('playback rate: clamps to 0.25–2×, snaps to 0.05× and steps around boundaries', () => {
  assert.deepEqual([...CORE.PLAYBACK_RATE_PRESETS], [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  assert.deepEqual(
    [0, 0.1, 0.25, 0.26, 1, 1.02, 1.07, 1.55, 1.99, 2, 2.1, 10].map((value) => CORE.normalizePlaybackRate(value)),
    [0.25, 0.25, 0.25, 0.25, 1, 1, 1.05, 1.55, 2, 2, 2, 2]
  );
  assert.equal(CORE.normalizePlaybackRate('1.25'), 1.25);
  for (const invalid of [null, undefined, '', 'abc', NaN, Infinity, -Infinity, {}]) {
    assert.equal(CORE.normalizePlaybackRate(invalid), 1, String(invalid));
  }
  assert.equal(CORE.stepPlaybackRate(1, 1), 1.05);
  assert.equal(CORE.stepPlaybackRate(1, -1), 0.95);
  assert.equal(CORE.stepPlaybackRate(1.25, 1), 1.3);
  assert.equal(CORE.stepPlaybackRate(1.25, -1), 1.2);
  assert.equal(CORE.stepPlaybackRate(1.95, 1), 2);
  assert.equal(CORE.stepPlaybackRate(2, 1), 2);
  assert.equal(CORE.stepPlaybackRate(0.3, -1), 0.25);
  assert.equal(CORE.stepPlaybackRate(0.25, -1), 0.25);
  assert.equal(CORE.stepPlaybackRate(1.5, 0), 1.5);
});

test('playback rate formatting: compact numeric labels without trailing zeros', () => {
  assert.deepEqual(
    [0.25, 0.3, 1, 1.05, 1.25, 1.5, 1.75, 2].map((value) => CORE.formatPlaybackRate(value)),
    ['0.25', '0.3', '1', '1.05', '1.25', '1.5', '1.75', '2']
  );
  assert.equal(CORE.formatPlaybackRate('1.333'), '1.33');
  assert.equal(CORE.formatPlaybackRate(NaN), '1');
});
