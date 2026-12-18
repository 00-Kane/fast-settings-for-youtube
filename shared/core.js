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
  });
});
