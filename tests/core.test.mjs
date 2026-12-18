import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const LANGS = require('../shared/languages.js');
const CORE = require('../shared/core.js');

const track = (id, name, extra = {}) => ({
  id,
  name,
  isDefault: false,
  isAutoDubbed: false,
  ...extra,
});

test('LANGUAGES: коды уникальны, у каждой записи есть название и короткий ярлык', () => {
  const codes = LANGS.LANGUAGES.map((language) => language.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const language of LANGS.LANGUAGES) {
    assert.match(language.code, /^[a-z]{2,3}(?:-[a-z0-9]+)?$/);
    assert.ok(language.name.length > 1, language.code);
    assert.ok(language.short.length >= 2 && language.short.length <= 3, language.code);
  }
  assert.ok(codes.includes('ru'));
  assert.ok(codes.includes('en'));
  assert.ok(codes.includes('zh-hans'));
  assert.ok(codes.includes('zh-hant'));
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

test('getLanguageInfo: знает популярные языки и умеет достроить неизвестный', () => {
  assert.deepEqual(
    (({ code, name, short }) => ({ code, name, short }))(LANGS.getLanguageInfo('ru')),
    { code: 'ru', name: 'Русский', short: 'RU' }
  );
  assert.equal(LANGS.getLanguageInfo('zh-Hant').name, 'Китайский (традиционный)');
  const unknown = LANGS.getLanguageInfo('tt');
  assert.equal(unknown.code, 'tt');
  assert.equal(unknown.short, 'TT');
  assert.ok(unknown.name.length >= 2);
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
