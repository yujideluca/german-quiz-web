// REQ WB-1: the quiz runs where the browser blocks storage, and the store says that nothing will survive a reload.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalStore } from '../src/store.js';

const working = () => {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    keys: () => [...data.keys()],
  };
};
const blocked = () => { throw new Error('SecurityError'); };

test('working storage is persistent and the check leaves nothing behind', () => {
  const storage = working();
  assert.equal(createLocalStore(storage).isPersistent(), true);
  assert.deepEqual(storage.keys(), []);
});

test('blocked storage: not persistent from the start, values still last for the session', () => {
  const store = createLocalStore({ getItem: blocked, setItem: blocked, removeItem: blocked });
  assert.equal(store.isPersistent(), false);
  store.saveGoal(50);
  store.saveProgress({ a: { cardId: 'a' } });
  assert.equal(store.loadGoal(), 50);
  assert.deepEqual(store.loadProgress(), { a: { cardId: 'a' } });
  store.clearProgress();
  assert.deepEqual(store.loadProgress(), {});
});

test('a browser whose localStorage property itself throws still gets a store', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: blocked });
  try {
    const store = createLocalStore();
    assert.equal(store.isPersistent(), false);
    store.saveTheme('DARK');
    assert.equal(store.loadTheme(), 'DARK');
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  }
});

test('a write that fails later (full quota) is noticed, and the newer value wins over the stored old one', () => {
  const storage = working();
  const store = createLocalStore(storage);
  store.saveGoal(30);
  storage.setItem = blocked;
  store.saveGoal(60);
  assert.equal(store.isPersistent(), false);
  assert.equal(store.loadGoal(), 60);
});

test('one refused write, then a successful one: what was held back is stored too and the store is persistent again', () => {
  const storage = working();
  const set = storage.setItem;
  const store = createLocalStore(storage);
  storage.setItem = blocked;
  store.saveGoal(60);
  storage.setItem = set;
  store.saveTheme('DARK');
  assert.equal(store.isPersistent(), true);
  assert.equal(storage.getItem('quiz.goal'), '60');
});

test('a refused start-up check is forgotten once a write succeeds', () => {
  const storage = working();
  const set = storage.setItem;
  storage.setItem = blocked;
  const store = createLocalStore(storage);
  assert.equal(store.isPersistent(), false);
  storage.setItem = set;
  store.saveGoal(60);
  assert.equal(store.isPersistent(), true);
});

test('a refused reset is carried out with the next successful write', () => {
  const storage = working();
  const remove = storage.removeItem;
  const store = createLocalStore(storage);
  store.saveProgress({ a: { cardId: 'a' } });
  storage.removeItem = blocked;
  store.clearProgress();
  assert.equal(store.isPersistent(), false);
  assert.deepEqual(store.loadProgress(), {});
  storage.removeItem = remove;
  store.saveGoal(60);
  assert.equal(store.isPersistent(), true);
  assert.equal(storage.getItem('quiz.progress'), null);
});

// REQ PE-2: damaged stored data is never silently destroyed; it is kept as a copy before anything new is written.
for (const [key, load, save] of [['quiz.progress', 'loadProgress', 'saveProgress'], ['quiz.history', 'loadHistory', 'saveHistory']]) {
  for (const damaged of ['{"a":', '[1]', '5', 'null']) {
    test(`damaged ${key} ${damaged}: kept under a second key, reported once, then replaced`, () => {
      const storage = working();
      storage.setItem(key, damaged);
      const store = createLocalStore(storage);
      assert.equal(store.hasUnreportedDamage(), false);
      assert.deepEqual(store[load](), {});
      store[save]({ b: 1 });
      assert.equal(storage.getItem(`${key}.corrupt`), damaged);
      assert.equal(store.hasUnreportedDamage(), true);
      store.acknowledgeDamage();
      assert.equal(store.hasUnreportedDamage(), false);
      const reloaded = createLocalStore(storage);
      assert.deepEqual(reloaded[load](), { b: 1 });
      assert.equal(reloaded.hasUnreportedDamage(), false);
    });
  }
}

test('a second damaged text does not overwrite the first copy', () => {
  const storage = working();
  for (const damaged of ['{"a":', '{"b":']) {
    storage.setItem('quiz.progress', damaged);
    createLocalStore(storage).loadProgress();
  }
  assert.equal(storage.getItem('quiz.progress.corrupt'), '{"a":');
  assert.equal(storage.getItem('quiz.progress.corrupt.2'), '{"b":');
});

test('while the browser refuses the copy, the damaged text is not overwritten', () => {
  const storage = working();
  const set = storage.setItem;
  storage.setItem('quiz.progress', '{"a":');
  storage.setItem = (k, v) => (k.includes('.corrupt') ? blocked() : set(k, v));
  const store = createLocalStore(storage);
  store.loadProgress();
  store.saveProgress({ b: 1 });
  assert.equal(storage.getItem('quiz.progress'), '{"a":');
  assert.equal(store.isPersistent(), false);
  assert.deepEqual(store.loadProgress(), { b: 1 });
  storage.setItem = set;
  store.saveGoal(60);
  assert.equal(storage.getItem('quiz.progress.corrupt'), '{"a":');
  assert.equal(storage.getItem('quiz.progress'), '{"b":1}');
  assert.equal(store.isPersistent(), true);
});

test('the notice about damaged data survives a reload until the player says OK', () => {
  const storage = working();
  storage.setItem('quiz.progress', '{"a":');
  createLocalStore(storage).loadProgress();
  const reloaded = createLocalStore(storage);
  reloaded.loadProgress();
  assert.equal(reloaded.hasUnreportedDamage(), true);
  reloaded.acknowledgeDamage();
  assert.equal(createLocalStore(storage).hasUnreportedDamage(), false);
});
