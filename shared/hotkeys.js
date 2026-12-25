// Loaded only by the popup and the isolated content script.
(() => {
  'use strict';
  const defaults = Object.freeze({ audio: 'KeyA', quality: 'KeyQ', slower: 'Comma', faster: 'Period' });
  const punctuation = {
    Comma: ',', Period: '.', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=',
    Semicolon: ';', Slash: '/', Quote: "'", Backquote: '`', Backslash: '\\',
  };
  const reserved = new Set(['KeyD', 'KeyE', 'KeyF', 'KeyB', 'KeyR', 'KeyU', 'KeyY', 'KeyO', 'KeyZ']);
  const actions = Object.keys(defaults);

  function valid(code) {
    return typeof code === 'string' && !reserved.has(code)
      && (/^Key[A-Z]$/.test(code) || Object.hasOwn(punctuation, code));
  }

  function resolve(value) {
    const keys = { ...defaults };
    const used = new Set();
    for (const action of actions) {
      const code = value?.keys?.[action];
      if (valid(code) || code === null) keys[action] = code;
      if (used.has(keys[action])) keys[action] = null;
      used.add(keys[action]);
    }
    return { enabled: value?.enabled === true, keys };
  }

  // Match the physical key across keyboard layouts. Never treat AltGr as Alt.
  function read(event) {
    if (!event.altKey || event.ctrlKey || event.shiftKey || event.metaKey || event.isComposing
      || event.getModifierState('AltGraph') || !valid(event.code)) return null;
    return event.code;
  }

  function match(config, event) {
    if (!config.enabled || event.defaultPrevented) return;
    const code = read(event);
    if (code) return actions.find(action => config.keys[action] === code);
  }

  const label = code => punctuation[code] || code.slice(3);
  globalThis.YASHotkeys = Object.freeze({ defaults, resolve, read, match, label });
})();
