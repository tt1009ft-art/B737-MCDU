(function (root) {
  'use strict';

  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const key = 'mcdu-v3';

  // Preserve the original persisted record when it cannot be interpreted. A
  // normal boot, timer or exit must never replace it with a default session.
  function open(getStorage, defaults) {
    let storage, stored = null, blocked = false, warning = '';
    try {
      storage = getStorage();
      const raw = storage.getItem(key);
      if (raw !== null) {
        stored = JSON.parse(raw);
        if (!record(stored)) throw Error('Saved record must be an object');
        for (const [field, fallback] of Object.entries(defaults)) {
          if (!Object.hasOwn(stored, field)) continue;
          if (record(fallback) && !record(stored[field]) ||
              Array.isArray(fallback) && !Array.isArray(stored[field])) {
            throw Error('Invalid saved field: ' + field);
          }
        }
        // Older records omit the clock altogether (or individual fields).
        const clock = { ...defaults.clock, ...stored.clock };
        if (![clock.wallTime, clock.simulationTime, clock.rate].every(Number.isFinite) ||
            clock.rate <= 0 || typeof clock.paused !== 'boolean' ||
            !Number.isFinite(new Date(clock.simulationTime).getTime())) {
          throw Error('Invalid saved clock');
        }
      }
    } catch (_) {
      stored = null;
      blocked = true;
      warning = '保存データを読み込めません。元のデータは上書きせず、このセッションのみ使用します。明示的なRESETで初期化できます。';
    }
    return {
      stored,
      get warning() { return warning; },
      save(value) {
        if (blocked) return false;
        try {
          storage = storage || getStorage();
          storage.setItem(key, JSON.stringify(value));
          warning = '';
          return true;
        } catch (_) {
          warning = '端末への保存に失敗しました。再起動すると変更が失われる可能性があります。';
          return false;
        }
      },
      reset() {
        blocked = false;
        warning = '';
      }
    };
  }

  const api = { key, open };
  if (typeof module === 'object') module.exports = api;
  else root.McduTrainingStorage = api;
})(globalThis);
