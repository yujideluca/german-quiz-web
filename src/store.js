// Browser storage (localStorage). Every access is guarded: a browser that blocks storage throws, and then
// the app keeps working from memory for the session and isPersistent() turns false, so the player can be told.
const KEYS = { progress: 'quiz.progress', history: 'quiz.history', goal: 'quiz.goal', theme: 'quiz.theme', language: 'quiz.language' };

const PROBE_KEY = 'quiz.probe';

export function createLocalStore(storage) {
  const unsaved = {};          // values the browser refused to keep; they are newer than what it holds
  let persistent = true;
  try {
    storage ??= globalThis.localStorage;   // with cookies blocked, reading this property already throws
    storage.setItem(PROBE_KEY, '1');
    storage.removeItem(PROBE_KEY);
  } catch { persistent = false; }
  const read = (key) => {
    if (key in unsaved) return unsaved[key];
    try { return storage.getItem(key); } catch { persistent = false; return null; }
  };
  const write = (key, value) => {
    try {
      storage.setItem(key, value);
      delete unsaved[key];
    } catch {
      persistent = false;      // default-ok: the quiz goes on from memory, and the notice says it will not survive a reload
      unsaved[key] = value;
    }
  };
  const readJson = (key, fallback) => {
    try { return JSON.parse(read(key)) ?? fallback; } catch { return fallback; }
  };
  return {
    /** False once the browser has refused storage: what is played now is lost at reload. */
    isPersistent: () => persistent,
    loadProgress: () => readJson(KEYS.progress, {}),
    saveProgress: (map) => write(KEYS.progress, JSON.stringify(map)),
    loadHistory: () => readJson(KEYS.history, {}),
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
    clearProgress: () => {
      delete unsaved[KEYS.progress];
      try { storage.removeItem(KEYS.progress); } catch { persistent = false; }
    },
  };
}
