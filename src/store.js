// Browser storage (localStorage). Every access is guarded: a browser that blocks storage throws, and then
// the app keeps working from memory and isPersistent() is false until everything is stored, so the player can be told.
// Stored progress or history that cannot be read is copied to <key>.corrupt before anything new is written.
const KEYS = { progress: 'quiz.progress', history: 'quiz.history', goal: 'quiz.goal', theme: 'quiz.theme', language: 'quiz.language' };

const PROBE_KEY = 'quiz.probe';
const UNSEEN_KEY = 'quiz.damage-unseen';   // stored, because the page may reload itself before the player has read the notice

export function createLocalStore(storage) {
  const unsaved = {};          // values (null: a removal) the browser has not taken yet; newer than what it holds
  const damaged = {};          // unreadable stored texts that have no copy yet
  let refused = false;         // the start-up check or a read failed and nothing has been written since
  try {
    storage ??= globalThis.localStorage;   // with cookies blocked, reading this property already throws
    storage.setItem(PROBE_KEY, '1');
    storage.removeItem(PROBE_KEY);
  } catch { refused = true; }
  const read = (key) => {
    if (key in unsaved) return unsaved[key];
    try { return storage.getItem(key); } catch { refused = true; return null; }
  };
  /** Copies a damaged text to the first free spare key; throws while the browser refuses, so it is not overwritten. */
  const setAside = (key) => {
    if (!(key in damaged)) return;
    let spare = `${key}.corrupt`;
    for (let n = 2; ![null, damaged[key]].includes(storage.getItem(spare)); n++) spare = `${key}.corrupt.${n}`;
    storage.setItem(spare, damaged[key]);
    delete damaged[key];
  };
  const put = (key, value) => {
    setAside(key);
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, value);
  };
  // Every write also retries what was refused before, so the notice goes away once everything is stored.
  const write = (key, value) => {
    unsaved[key] = value;
    for (const [k, v] of Object.entries(unsaved)) {
      try {
        put(k, v);
        delete unsaved[k];
        refused = false;
      } catch { /* default-ok: it stays in memory, and the notice says it will not survive a reload */ }
    }
  };
  const readMap = (key) => {
    const text = read(key);
    if (!text) return {};
    try {
      const value = JSON.parse(text);
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) return value;
    } catch { /* default-ok: handled as damaged below, like a text that is no map */ }
    damaged[key] = text;
    try {
      setAside(key);
      storage.removeItem(key);   // the copy is made: the next start finds nothing to report again
    } catch { /* default-ok: the text stays under its own key, and put() copies it before any overwrite */ }
    write(UNSEEN_KEY, '1');
    return {};
  };
  return {
    /** False while something could not be stored: it is lost at reload. */
    isPersistent: () => !refused && Object.keys(unsaved).length === 0,
    /** True from the moment unreadable stored data was found until acknowledgeDamage(). */
    hasUnreportedDamage: () => read(UNSEEN_KEY) !== null,
    acknowledgeDamage: () => write(UNSEEN_KEY, null),
    loadProgress: () => readMap(KEYS.progress),
    saveProgress: (map) => write(KEYS.progress, JSON.stringify(map)),
    loadHistory: () => readMap(KEYS.history),
    saveHistory: (h) => write(KEYS.history, JSON.stringify(h)),
    loadGoal: () => {
      const g = Number(read(KEYS.goal));
      return Number.isFinite(g) && g >= 10 && g <= 100 ? g : 20;
    },
    saveGoal: (g) => write(KEYS.goal, String(g)),
    loadTheme: () => read(KEYS.theme) ?? 'SYSTEM',
    saveTheme: (t) => write(KEYS.theme, t),
    loadLanguage: () => {
      const choice = read(KEYS.language);
      return ['SYSTEM', 'en', 'de', 'pt', 'es'].includes(choice) ? choice : 'SYSTEM';
    },
    saveLanguage: (l) => write(KEYS.language, l),
    clearProgress: () => write(KEYS.progress, null),
  };
}
