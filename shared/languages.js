(function exposeLanguages(root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.YASLanguages = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLanguages() {
  'use strict';

  // Порядок и состав списка ориентированы на языки, для которых YouTube
  // чаще всего предлагает автоматический дубляж. Если язык браузера не
  // входит в список, расширение всё равно умеет работать с ним: название
  // подставляется через Intl.DisplayNames.
  const LANGUAGES = Object.freeze([
    { code: 'ru', name: 'Русский', short: 'RU', popular: true },
    { code: 'en', name: 'Английский', short: 'EN', popular: true },
    { code: 'uk', name: 'Украинский', short: 'UK', popular: true },
    { code: 'de', name: 'Немецкий', short: 'DE', popular: true },
    { code: 'fr', name: 'Французский', short: 'FR', popular: true },
    { code: 'es', name: 'Испанский', short: 'ES', popular: true },
    { code: 'it', name: 'Итальянский', short: 'IT', popular: true },
    { code: 'pt', name: 'Португальский', short: 'PT', popular: true },
    { code: 'pl', name: 'Польский', short: 'PL', popular: true },
    { code: 'tr', name: 'Турецкий', short: 'TR', popular: true },
    { code: 'ar', name: 'Арабский', short: 'AR', popular: true },
    { code: 'hi', name: 'Хинди', short: 'HI', popular: true },
    { code: 'id', name: 'Индонезийский', short: 'ID', popular: true },
    { code: 'ja', name: 'Японский', short: 'JA', popular: true },
    { code: 'ko', name: 'Корейский', short: 'KO', popular: true },
    { code: 'zh-hans', name: 'Китайский (упрощённый)', short: 'ZH', popular: true },
    { code: 'zh-hant', name: 'Китайский (традиционный)', short: 'ZH', popular: true },
    { code: 'bn', name: 'Бенгальский', short: 'BN', popular: true },
    { code: 'nl', name: 'Нидерландский', short: 'NL', popular: true },
    { code: 'he', name: 'Иврит', short: 'HE', popular: true },
    { code: 'ml', name: 'Малаялам', short: 'ML', popular: true },
    { code: 'pa', name: 'Панджаби', short: 'PA', popular: true },
    { code: 'ro', name: 'Румынский', short: 'RO', popular: true },
    { code: 'sw', name: 'Суахили', short: 'SW', popular: true },
    { code: 'ta', name: 'Тамильский', short: 'TA', popular: true },
    { code: 'te', name: 'Телугу', short: 'TE', popular: true },
    { code: 'th', name: 'Тайский', short: 'TH', popular: true },
    { code: 'ur', name: 'Урду', short: 'UR', popular: true },
    { code: 'vi', name: 'Вьетнамский', short: 'VI', popular: true },

    { code: 'az', name: 'Азербайджанский', short: 'AZ' },
    { code: 'be', name: 'Белорусский', short: 'BE' },
    { code: 'bg', name: 'Болгарский', short: 'BG' },
    { code: 'cs', name: 'Чешский', short: 'CS' },
    { code: 'da', name: 'Датский', short: 'DA' },
    { code: 'el', name: 'Греческий', short: 'EL' },
    { code: 'et', name: 'Эстонский', short: 'ET' },
    { code: 'fa', name: 'Персидский', short: 'FA' },
    { code: 'fi', name: 'Финский', short: 'FI' },
    { code: 'fil', name: 'Филиппинский', short: 'FIL' },
    { code: 'hr', name: 'Хорватский', short: 'HR' },
    { code: 'hu', name: 'Венгерский', short: 'HU' },
    { code: 'hy', name: 'Армянский', short: 'HY' },
    { code: 'ka', name: 'Грузинский', short: 'KA' },
    { code: 'kk', name: 'Казахский', short: 'KK' },
    { code: 'ky', name: 'Киргизский', short: 'KY' },
    { code: 'lt', name: 'Литовский', short: 'LT' },
    { code: 'lv', name: 'Латышский', short: 'LV' },
    { code: 'mk', name: 'Македонский', short: 'MK' },
    { code: 'mn', name: 'Монгольский', short: 'MN' },
    { code: 'ms', name: 'Малайский', short: 'MS' },
    { code: 'no', name: 'Норвежский', short: 'NO' },
    { code: 'sk', name: 'Словацкий', short: 'SK' },
    { code: 'sl', name: 'Словенский', short: 'SL' },
    { code: 'sq', name: 'Албанский', short: 'SQ' },
    { code: 'sr', name: 'Сербский', short: 'SR' },
    { code: 'sv', name: 'Шведский', short: 'SV' },
    { code: 'tg', name: 'Таджикский', short: 'TG' },
    { code: 'tk', name: 'Туркменский', short: 'TK' },
    { code: 'uz', name: 'Узбекский', short: 'UZ' },
  ]);

  const BY_CODE = new Map(LANGUAGES.map((language) => [language.code, language]));

  function normalizeCode(value) {
    return String(value == null ? '' : value).trim().replace(/_/g, '-').toLowerCase();
  }

  /**
   * Язык по умолчанию — язык интерфейса браузера. Для языков без региона
   * храним короткий код: он подходит к любой региональной дорожке.
   */
  function getDefaultLanguage(locale) {
    const raw = normalizeCode(locale);
    if (!raw) return 'en';
    const parts = raw.split('-').filter(Boolean);
    let base = parts[0] || 'en';
    if (base === 'in') base = 'id';       // устаревший код индонезийского
    if (base === 'iw') base = 'he';       // устаревший код иврита
    if (base === 'nb' || base === 'nn') base = 'no';
    if (base === 'zh') {
      const traditional = parts.some((part) => ['hant', 'tw', 'hk', 'mo', 'cht'].includes(part));
      return traditional ? 'zh-hant' : 'zh-hans';
    }
    return base;
  }

  function displayNameFromIntl(code) {
    try {
      const names = new Intl.DisplayNames(['ru'], { type: 'language', fallback: 'none' });
      const value = names.of(code);
      if (value) return value.charAt(0).toUpperCase() + value.slice(1);
    } catch (_) {
      // Intl может быть недоступен в старых движках — ниже есть запасной вариант.
    }
    return '';
  }

  function getLanguageInfo(code) {
    const normalized = normalizeCode(code);
    const known = BY_CODE.get(normalized);
    if (known) return known;
    const base = normalized.split('-')[0] || 'en';
    const name = displayNameFromIntl(base) || base.toUpperCase();
    return {
      code: normalized || base,
      name,
      short: base.slice(0, 3).toUpperCase(),
      popular: false,
    };
  }

  return Object.freeze({
    LANGUAGES,
    normalizeCode,
    getDefaultLanguage,
    getLanguageInfo,
  });
});
