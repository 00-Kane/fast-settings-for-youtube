(function exposeLanguages(root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.YASLanguages = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLanguages() {
  'use strict';

  // Each entry has an English name for English UI sentences and a native name
  // for the language pickers. Native names are never translated: Русский stays
  // Русский, 简体中文 stays 简体中文, Deutsch stays Deutsch in every UI language.
  // `flag` is the country whose flag represents the language (origin or main
  // native-speaker country); REGION_FLAGS below refines it for regional tracks.
  const LANGUAGES = Object.freeze([
    { code: 'ru', name: 'Russian', nativeName: 'Русский', short: 'RU', flag: 'ru', popular: true },
    { code: 'en', name: 'English', nativeName: 'English', short: 'EN', flag: 'gb', popular: true },
    { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', short: 'UK', flag: 'ua', popular: true },
    { code: 'de', name: 'German', nativeName: 'Deutsch', short: 'DE', flag: 'de', popular: true },
    { code: 'fr', name: 'French', nativeName: 'Français', short: 'FR', flag: 'fr', popular: true },
    { code: 'es', name: 'Spanish', nativeName: 'Español', short: 'ES', flag: 'es', popular: true },
    { code: 'it', name: 'Italian', nativeName: 'Italiano', short: 'IT', flag: 'it', popular: true },
    { code: 'pt', name: 'Portuguese', nativeName: 'Português', short: 'PT', flag: 'pt', popular: true },
    { code: 'pl', name: 'Polish', nativeName: 'Polski', short: 'PL', flag: 'pl', popular: true },
    { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', short: 'TR', flag: 'tr', popular: true },
    { code: 'ar', name: 'Arabic', nativeName: 'العربية', short: 'AR', flag: 'sa', popular: true },
    { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', short: 'HI', flag: 'in', popular: true },
    { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', short: 'ID', flag: 'id', popular: true },
    { code: 'ja', name: 'Japanese', nativeName: '日本語', short: 'JA', flag: 'jp', popular: true },
    { code: 'ko', name: 'Korean', nativeName: '한국어', short: 'KO', flag: 'kr', popular: true },
    { code: 'zh-hans', name: 'Chinese (Simplified)', nativeName: '简体中文', short: 'ZH', flag: 'cn', popular: true },
    { code: 'zh-hant', name: 'Chinese (Traditional)', nativeName: '繁體中文', short: 'ZH', flag: 'tw', popular: true },
    { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', short: 'BN', flag: 'bd', popular: true },
    { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', short: 'NL', flag: 'nl', popular: true },
    { code: 'he', name: 'Hebrew', nativeName: 'עברית', short: 'HE', flag: 'il', popular: true },
    { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', short: 'ML', flag: 'in', popular: true },
    { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', short: 'PA', flag: 'in', popular: true },
    { code: 'ro', name: 'Romanian', nativeName: 'Română', short: 'RO', flag: 'ro', popular: true },
    { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', short: 'SW', flag: 'tz', popular: true },
    { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', short: 'TA', flag: 'in', popular: true },
    { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', short: 'TE', flag: 'in', popular: true },
    { code: 'th', name: 'Thai', nativeName: 'ไทย', short: 'TH', flag: 'th', popular: true },
    { code: 'ur', name: 'Urdu', nativeName: 'اردو', short: 'UR', flag: 'pk', popular: true },
    { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', short: 'VI', flag: 'vn', popular: true },

    { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycanca', short: 'AZ', flag: 'az' },
    { code: 'be', name: 'Belarusian', nativeName: 'Беларуская', short: 'BE', flag: 'by' },
    { code: 'bg', name: 'Bulgarian', nativeName: 'Български', short: 'BG', flag: 'bg' },
    { code: 'cs', name: 'Czech', nativeName: 'Čeština', short: 'CS', flag: 'cz' },
    { code: 'da', name: 'Danish', nativeName: 'Dansk', short: 'DA', flag: 'dk' },
    { code: 'el', name: 'Greek', nativeName: 'Ελληνικά', short: 'EL', flag: 'gr' },
    { code: 'et', name: 'Estonian', nativeName: 'Eesti', short: 'ET', flag: 'ee' },
    { code: 'fa', name: 'Persian', nativeName: 'فارسی', short: 'FA', flag: 'ir' },
    { code: 'fi', name: 'Finnish', nativeName: 'Suomi', short: 'FI', flag: 'fi' },
    { code: 'fil', name: 'Filipino', nativeName: 'Filipino', short: 'FIL', flag: 'ph' },
    { code: 'hr', name: 'Croatian', nativeName: 'Hrvatski', short: 'HR', flag: 'hr' },
    { code: 'hu', name: 'Hungarian', nativeName: 'Magyar', short: 'HU', flag: 'hu' },
    { code: 'hy', name: 'Armenian', nativeName: 'Հայերեն', short: 'HY', flag: 'am' },
    { code: 'ka', name: 'Georgian', nativeName: 'ქართული', short: 'KA', flag: 'ge' },
    { code: 'kk', name: 'Kazakh', nativeName: 'Қазақ тілі', short: 'KK', flag: 'kz' },
    { code: 'ky', name: 'Kyrgyz', nativeName: 'Кыргызча', short: 'KY', flag: 'kg' },
    { code: 'lt', name: 'Lithuanian', nativeName: 'Lietuvių', short: 'LT', flag: 'lt' },
    { code: 'lv', name: 'Latvian', nativeName: 'Latviešu', short: 'LV', flag: 'lv' },
    { code: 'mk', name: 'Macedonian', nativeName: 'Македонски', short: 'MK', flag: 'mk' },
    { code: 'mn', name: 'Mongolian', nativeName: 'Монгол', short: 'MN', flag: 'mn' },
    { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', short: 'MS', flag: 'my' },
    { code: 'no', name: 'Norwegian', nativeName: 'Norsk', short: 'NO', flag: 'no' },
    { code: 'sk', name: 'Slovak', nativeName: 'Slovenčina', short: 'SK', flag: 'sk' },
    { code: 'sl', name: 'Slovenian', nativeName: 'Slovenščina', short: 'SL', flag: 'si' },
    { code: 'sq', name: 'Albanian', nativeName: 'Shqip', short: 'SQ', flag: 'al' },
    { code: 'sr', name: 'Serbian', nativeName: 'Српски', short: 'SR', flag: 'rs' },
    { code: 'sv', name: 'Swedish', nativeName: 'Svenska', short: 'SV', flag: 'se' },
    { code: 'tg', name: 'Tajik', nativeName: 'Тоҷикӣ', short: 'TG', flag: 'tj' },
    { code: 'tk', name: 'Turkmen', nativeName: 'Türkmen dili', short: 'TK', flag: 'tm' },
    { code: 'uz', name: 'Uzbek', nativeName: 'Oʻzbekcha', short: 'UZ', flag: 'uz' },
  ].map((language) => Object.freeze(language)));

  const BY_CODE = new Map(LANGUAGES.map((language) => [language.code, language]));

  // Regional tracks get the flag of the most common country for that variant.
  // If a code is not listed here, the base language flag is used.
  const REGION_FLAGS = Object.freeze({
    'en-us': 'us', 'en-gb': 'gb', 'en-au': 'au', 'en-ca': 'ca', 'en-in': 'in', 'en-nz': 'nz', 'en-za': 'za',
    'en-ie': 'ie', 'en-sg': 'sg', 'en-ng': 'ng', 'en-ke': 'ke', 'en-ph': 'ph',
    'es-es': 'es', 'es-mx': 'mx', 'es-ar': 'ar', 'es-co': 'co', 'es-cl': 'cl', 'es-pe': 'pe', 'es-ve': 've',
    'es-us': 'us', 'es-419': 'mx',
    'pt-br': 'br', 'pt-pt': 'pt', 'fr-fr': 'fr', 'fr-ca': 'ca', 'fr-be': 'be', 'fr-ch': 'ch',
    'de-de': 'de', 'de-at': 'at', 'de-ch': 'ch', 'it-it': 'it',
    'zh-cn': 'cn', 'zh-sg': 'cn', 'zh-hans': 'cn', 'zh-tw': 'tw', 'zh-hk': 'hk', 'zh-mo': 'mo', 'zh-hant': 'tw',
    'ru-ru': 'ru', 'uk-ua': 'ua', 'ar-sa': 'sa', 'ar-eg': 'eg', 'ar-ae': 'ae', 'ar-ma': 'ma', 'ar-dz': 'dz',
    'hi-in': 'in', 'bn-bd': 'bd', 'bn-in': 'in', 'ur-pk': 'pk', 'pa-in': 'in', 'ta-in': 'in', 'te-in': 'in', 'ml-in': 'in',
    'ja-jp': 'jp', 'ko-kr': 'kr', 'id-id': 'id', 'ms-my': 'my', 'tr-tr': 'tr', 'vi-vn': 'vn', 'th-th': 'th',
    'pl-pl': 'pl', 'nl-nl': 'nl', 'ro-ro': 'ro', 'el-gr': 'gr', 'cs-cz': 'cz', 'sv-se': 'se', 'da-dk': 'dk',
    'fi-fi': 'fi', 'no-no': 'no', 'hu-hu': 'hu', 'he-il': 'il', 'fa-ir': 'ir', 'sk-sk': 'sk', 'bg-bg': 'bg', 'hr-hr': 'hr',
    'sr-rs': 'rs', 'sl-si': 'si', 'lt-lt': 'lt', 'lv-lv': 'lv', 'et-ee': 'ee', 'fil-ph': 'ph', 'sw-tz': 'tz',
  });

  const FLAG_COUNTRIES = Object.freeze(Array.from(new Set([
    ...LANGUAGES.map((language) => language.flag),
    ...Object.values(REGION_FLAGS),
  ])).sort());

  function normalizeCode(value) {
    return String(value == null ? '' : value).trim().replace(/_/g, '-').toLowerCase();
  }

  /**
   * Default language = the browser UI language. For languages without a region
   * we keep the short code: it matches any regional track. Chinese is split
   * into Simplified and Traditional because the tracks do not substitute for
   * each other.
   */
  function getDefaultLanguage(locale) {
    const raw = normalizeCode(locale);
    if (!raw) return 'en';
    const parts = raw.split('-').filter(Boolean);
    let base = parts[0] || 'en';
    if (base === 'in') base = 'id';       // legacy Indonesian code
    if (base === 'iw') base = 'he';       // legacy Hebrew code
    if (base === 'nb' || base === 'nn') base = 'no';
    if (base === 'zh') {
      const traditional = parts.some((part) => ['hant', 'tw', 'hk', 'mo', 'cht'].includes(part));
      return traditional ? 'zh-hant' : 'zh-hans';
    }
    return base;
  }

  function displayNameFromIntl(locale, type, code) {
    try {
      const names = new Intl.DisplayNames([locale], { type, fallback: 'none' });
      const value = names.of(code);
      if (value && value !== code && value !== code.toUpperCase()) return value;
    } catch (_) {
      // Intl may be unavailable or not know the code: callers provide a fallback.
    }
    return '';
  }

  function capitalize(value) {
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : '';
  }

  function splitCode(code) {
    const normalized = normalizeCode(code);
    const tokens = normalized.split('-').filter(Boolean);
    const base = tokens[0] || '';
    let script = '';
    const regions = [];
    for (const token of tokens.slice(1)) {
      if (/^[a-z]{4}$/.test(token)) {
        if (!script) script = token;
      } else if (/^(?:[a-z]{2}|\d{3})$/.test(token)) {
        regions.push(token);
      }
    }
    return { normalized, base, script, regions };
  }

  function regionName(region, locale) {
    const fromIntl = displayNameFromIntl(locale, 'region', region.toUpperCase());
    return fromIntl || region.toUpperCase();
  }

  const dynamicCache = new Map();
  const displayNameCache = new Map();
  const RU_SPECIAL_NAMES = Object.freeze({
    'zh-hans': 'Китайский (упрощённый)',
    'zh-hant': 'Китайский (традиционный)',
  });

  function getLanguageInfo(code) {
    const normalized = normalizeCode(code) || 'en';
    const known = BY_CODE.get(normalized);
    if (known) return known;
    if (dynamicCache.has(normalized)) return dynamicCache.get(normalized);

    const parsed = splitCode(normalized);
    const base = parsed.base || 'en';
    const knownBase = BY_CODE.get(base);

    if (base === 'zh') {
      const traditional = parsed.script === 'hant'
        || (!parsed.script && parsed.regions.some((region) => ['tw', 'hk', 'mo'].includes(region)));
      const variant = BY_CODE.get(traditional ? 'zh-hant' : 'zh-hans');
      const info = Object.freeze({
        code: normalized,
        name: variant.name,
        nativeName: variant.nativeName,
        short: variant.short,
        flag: variant.flag,
        popular: false,
      });
      dynamicCache.set(normalized, info);
      return info;
    }

    const nativeBase = knownBase
      ? (knownBase.nativeName || knownBase.name)
      : (capitalize(displayNameFromIntl(base, 'language', base)) || base.toUpperCase());
    const englishBase = knownBase
      ? knownBase.name
      : (capitalize(displayNameFromIntl('en', 'language', base)) || nativeBase);

    const region = parsed.regions[0] || '';
    let nativeName = nativeBase;
    let englishName = englishBase;
    if (region) {
      const nativeRegion = regionName(region, base);
      const englishRegion = regionName(region, 'en');
      nativeName = `${nativeBase} (${nativeRegion})`;
      englishName = `${englishBase} (${englishRegion})`;
    }

    let short = base.slice(0, 3).toUpperCase();
    if (knownBase) short = knownBase.short;

    const flag = REGION_FLAGS[normalized]
      || (knownBase && knownBase.flag)
      || (region && /^[a-z]{2}$/.test(region) ? region : '')
      || '_generic';

    const info = Object.freeze({
      code: normalized,
      name: englishName,
      nativeName,
      short,
      flag,
      popular: false,
    });
    dynamicCache.set(normalized, info);
    return info;
  }

  /**
   * Language name for interface sentences (not for list labels — those always
   * use the native `nativeName`). English uses the curated catalog names;
   * other interface locales are built through Intl.DisplayNames with an
   * English fallback. The interface language controls this, not the browser.
   */
  function getDisplayName(code, locale) {
    const normalized = normalizeCode(code) || 'en';
    const ui = normalizeCode(locale).split('-')[0] || 'en';
    const info = getLanguageInfo(normalized);
    if (ui === 'en') return info.name;
    if (ui === 'ru' && RU_SPECIAL_NAMES[normalized]) return RU_SPECIAL_NAMES[normalized];
    const key = `${ui}|${normalized}`;
    if (displayNameCache.has(key)) return displayNameCache.get(key);
    let value = '';
    try {
      value = new Intl.DisplayNames([ui], { type: 'language', fallback: 'none' }).of(normalized);
    } catch (_) {}
    const result = value ? capitalize(value) : info.name;
    displayNameCache.set(key, result);
    return result;
  }

  return Object.freeze({
    LANGUAGES,
    REGION_FLAGS,
    FLAG_COUNTRIES,
    normalizeCode,
    getDefaultLanguage,
    getLanguageInfo,
    getDisplayName,
  });
});
