(function exposeCore(root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.YASCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createCore() {
  'use strict';

  const FOUR_LETTER_SCRIPT = /^[a-z]{4}$/;
  const REGION_OR_SCRIPT_TAIL = /^([a-z]{2,3})(?:[-_][a-z0-9]{2,8})*/i;
  const ZH_REGION_SCRIPT = Object.freeze({
    cn: 'hans',
    sg: 'hans',
    tw: 'hant',
    hk: 'hant',
    mo: 'hant',
  });
  const PLAYBACK_RATE_MIN = 0.25;
  const PLAYBACK_RATE_MAX = 2;
  const PREMIUM_RATE_MAX = 3;
  const PLAYBACK_RATE_STEP = 0.05;
  const PLAYBACK_RATE_DEFAULT = 1;
  const PLAYBACK_RATE_PRESETS = Object.freeze([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  // YouTube подписывает оригинальную дорожку словом «original» на языке
  // интерфейса: "English (US) original", "Английский (США) оригинал" и т.п.
  // Флаг isDefault для этого не подходит: YouTube может поставить его
  // автоматически выбранному дублю, поэтому оригинал определяем по подписи.
  const ORIGINAL_LABEL_STEMS = Object.freeze([
    'original', 'оригинал', 'оригінал', 'арыгінал',
    'origineel', 'originele', 'origjinal', 'orijinal', 'oryginal', 'oryginał',
    'originaal', 'oriģināl', 'originalus', 'orihinal', 'originale',
    'изворн', 'původní', 'pôvodn', 'puvodni', 'puvodne', 'eredeti', 'alkuperäinen',
    'αρχικό', 'πρωτότυπ', 'оригинален', 'оригінальн',
    '原版', '原声', '原聲', '原始', '原音', '原生', 'オリジナル', '元の音声',
    '오리지널', '원본', '원어', 'मूल', 'मौलिक', 'মূল',
    'أصلي', 'اصلي', 'اصلی', 'أصلى', 'מקורי', 'מקור', 'ต้นฉบับ', 'ออริจินัล',
    'gốc', 'nguyên bản', 'asli', 'asili', 'түпнұсқа', 'түпнуска', 'эх хувь',
  ]);

  /**
   * Чистая проверка: является ли подпись дорожки подписью оригинала YouTube.
   * Не зависит от isDefault/isAutoDubbed и от текущего выбранного языка.
   */
  function isOriginalTrackLabel(name) {
    if (typeof name !== 'string') return false;
    const value = name.toLowerCase();
    return ORIGINAL_LABEL_STEMS.some((stem) => value.includes(stem));
  }

  /**
   * Превращает id звуковой дорожки YouTube в языковой код.
   * Примеры: "ru.3" -> "ru", "en-US.4" -> "en-us", "zh-Hans.2" -> "zh-hans".
   */
  function normalizeTrackIdToCode(trackId) {
    const raw = String(trackId == null ? '' : trackId).trim().replace(/_/g, '-').toLowerCase();
    if (!raw) return '';
    const match = raw.match(REGION_OR_SCRIPT_TAIL);
    return match ? match[0].toLowerCase() : '';
  }

  function parseLanguageCode(code) {
    const normalized = String(code == null ? '' : code).trim().replace(/_/g, '-').toLowerCase();
    const tokens = normalized.split('-').filter(Boolean);
    const base = tokens[0] || '';
    let script = '';
    const regions = [];
    for (const token of tokens.slice(1)) {
      if (FOUR_LETTER_SCRIPT.test(token)) {
        if (!script) script = token;
        continue;
      }
      if (/^(?:[a-z]{2}|\d{3})$/.test(token)) regions.push(token);
    }
    if (base === 'zh' && !script) {
      for (const region of regions) {
        if (ZH_REGION_SCRIPT[region]) {
          script = ZH_REGION_SCRIPT[region];
          break;
        }
      }
    }
    return { base, script, regions, normalized };
  }

  /**
   * Чистая функция: собирает нормализованный список дорожек из данных
   * getLanguageInfo(). Некорректные и повторяющиеся элементы отбрасываются.
   */
  function normalizeTracks(specs) {
    const result = [];
    const seen = new Set();
    if (!Array.isArray(specs)) return result;
    for (const spec of specs) {
      if (!spec || typeof spec !== 'object') continue;
      const id = typeof spec.id === 'string' ? spec.id.trim() : '';
      if (!id || seen.has(id)) continue;
      const code = normalizeTrackIdToCode(id)
        || (typeof spec.code === 'string' ? normalizeTrackIdToCode(spec.code) : '');
      if (!code) continue;
      seen.add(id);
      const providedName = typeof spec.name === 'string' ? spec.name.trim() : '';
      // Только подпись YouTube. isDefault сюда намеренно не подмешивается:
      // он может указывать на автоматически выбранный дубль (например, ru.3).
      const originalFromLabel = isOriginalTrackLabel(providedName);
      result.push({
        id,
        code,
        name: providedName || id,
        isOriginal: originalFromLabel,
        isAutoDubbed: Boolean(spec.isAutoDubbed),
      });
    }
    // Для очень старых роликов без подписи «original» оставляем последний
    // запасной вариант: оригинальная дорожка имела id с суффиксом .4.
    if (result.length > 0 && !result.some((track) => track.isOriginal)) {
      const legacyOriginal = pickOriginalTrack(result);
      if (legacyOriginal) legacyOriginal.isOriginal = true;
    }
    return result;
  }

  /**
   * Чем выше оценка, тем лучше дорожка подходит выбранному языку.
   * - точное совпадение кода (ru == ru) побеждает;
   * - региональные варианты одного языка считаются совместимыми;
   * - упрощённый и традиционный китайский не подменяют друг друга;
   * - для нейтрального "en" оригинальная английская дорожка предпочтительнее дубляжа.
   */
  function scoreTrack(track, targetCode) {
    if (!track || typeof track !== 'object') return -Infinity;
    const trackCode = typeof track.code === 'string' && track.code
      ? parseLanguageCode(track.code).normalized
      : normalizeTrackIdToCode(track.id);
    const target = parseLanguageCode(targetCode);
    const candidate = parseLanguageCode(trackCode);
    if (!target.base || !candidate.base || target.base !== candidate.base) return -Infinity;
    if (target.script && candidate.script && target.script !== candidate.script) return -Infinity;

    let score = 0;
    if (target.normalized === candidate.normalized) score += 1000;
    if (target.script && candidate.script === target.script) score += 120;
    for (const region of target.regions) {
      if (candidate.regions.includes(region)) score += 60;
    }
    if (track.isOriginal) score += 10;
    if (track.isAutoDubbed === false) score += 1;
    return score;
  }

  function pickTargetTrack(tracks, targetCode) {
    if (!Array.isArray(tracks)) return null;
    let best = null;
    let bestScore = -Infinity;
    for (const track of tracks) {
      const score = scoreTrack(track, targetCode);
      if (score > bestScore) {
        best = track;
        bestScore = score;
      }
    }
    return best;
  }

  /**
   * Для кнопки перевода выбираем только переведённые дорожки: оригинал
   * не считается переводом. Это важно для переключателя «перевод ↔ оригинал»:
   * активная красная кнопка всегда означает, что играет именно перевод.
   */
  function pickTranslationTrack(tracks, targetCode) {
    if (!Array.isArray(tracks)) return null;
    let best = null;
    let bestScore = -Infinity;
    for (const track of tracks) {
      if (!track || track.isOriginal) continue;
      const score = scoreTrack(track, targetCode);
      if (score > bestScore) {
        best = track;
        bestScore = score;
      }
    }
    return best;
  }

  function pickOriginalTrack(tracks) {
    if (!Array.isArray(tracks)) return null;
    const byName = tracks.find((track) => (
      track && typeof track === 'object' && typeof track.name === 'string' && isOriginalTrackLabel(track.name)
    ));
    if (byName) return byName;
    const byId = tracks.find((track) => (
      track && typeof track.id === 'string' && /\.4$/.test(track.id)
    ));
    return byId || null;
  }

  /**
   * View-model for the in-player language picker: the original audio track(s)
   * go on top, everything else below. No catalog languages are added — the
   * rows are exactly the tracks the player returned. The order inside each
   * group is the order supplied by the player.
   */
  function splitTracksOriginalFirst(tracks, originalId) {
    const original = [];
    const translations = [];
    if (!Array.isArray(tracks)) return { original, translations };
    const id = typeof originalId === 'string' ? originalId : '';
    for (const track of tracks) {
      if (!track || typeof track !== 'object') continue;
      const isOriginal = id ? track.id === id : Boolean(track.isOriginal);
      (isOriginal ? original : translations).push(track);
    }
    return { original, translations };
  }

  /**
   * Playback-speed values are stored as plain numbers. User choices are snapped
   * to the 0.05 step and clamped to YouTube's regular 0.25–2 range. Keeping the
   * value numeric (rather than an index of a preset) leaves room for a future
   * slider without changing stored preferences.
   */
  function normalizePlaybackRate(value, fallback = PLAYBACK_RATE_DEFAULT, limit = PLAYBACK_RATE_MAX) {
    let number = null;
    if (typeof value === 'number') number = value;
    else if (typeof value === 'string' && value.trim() !== '') number = Number(value);
    if (!Number.isFinite(number)) {
      const fallbackNumber = typeof fallback === 'number' ? fallback : PLAYBACK_RATE_DEFAULT;
      return Number.isFinite(fallbackNumber) ? fallbackNumber : PLAYBACK_RATE_DEFAULT;
    }
    const clamped = Math.min(limit, PREMIUM_RATE_MAX, Math.max(PLAYBACK_RATE_MIN, number));
    const ticks = Math.round(clamped / PLAYBACK_RATE_STEP);
    return Number((ticks * PLAYBACK_RATE_STEP).toFixed(2));
  }

  function stepPlaybackRate(value, direction, limit = PLAYBACK_RATE_MAX) {
    const current = normalizePlaybackRate(value, PLAYBACK_RATE_DEFAULT, limit);
    const numericDirection = Number(direction);
    const sign = numericDirection > 0 ? 1 : (numericDirection < 0 ? -1 : 0);
    if (!sign) return current;
    const ticks = Math.round(current / PLAYBACK_RATE_STEP) + sign;
    const minTicks = Math.round(PLAYBACK_RATE_MIN / PLAYBACK_RATE_STEP);
    const maxTicks = Math.round(Math.min(limit, PREMIUM_RATE_MAX) / PLAYBACK_RATE_STEP);
    return Number((Math.min(maxTicks, Math.max(minTicks, ticks)) * PLAYBACK_RATE_STEP).toFixed(2));
  }

  function formatPlaybackRate(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) return '1';
    return String(Number(numeric.toFixed(2)));
  }

  return Object.freeze({
    isOriginalTrackLabel,
    normalizeTrackIdToCode,
    parseLanguageCode,
    normalizeTracks,
    scoreTrack,
    pickTargetTrack,
    pickTranslationTrack,
    pickOriginalTrack,
    splitTracksOriginalFirst,
    PLAYBACK_RATE_MIN,
    PLAYBACK_RATE_MAX,
    PREMIUM_RATE_MAX,
    PLAYBACK_RATE_STEP,
    PLAYBACK_RATE_DEFAULT,
    PLAYBACK_RATE_PRESETS,
    normalizePlaybackRate,
    stepPlaybackRate,
    formatPlaybackRate,
  });
});
