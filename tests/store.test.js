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
