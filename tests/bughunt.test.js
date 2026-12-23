// Found by the first maintenance review (see ~/dev/QuizApp/docs/TESTES-AUTOMATIZADOS.md): the web twin behaves like the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foldForSearch, dailyProgress, clampDailyGoal, MAX_DAILY_GOAL, MIN_DAILY_GOAL } from '../src/domain.js';

test('search folds the sharp s to ss and still ignores case and umlauts', () => {
  assert.ok(foldForSearch('Straße').includes(foldForSearch('strasse')));
  assert.ok(foldForSearch('Stühle').includes(foldForSearch('STUHLE')));
});

test('the bar fraction is defined for a zero goal (empty without answers, full with any)', () => {
  assert.equal(dailyProgress({}, 5, 0).fraction, 0);
  assert.equal(dailyProgress({ 5: 3 }, 5, 0).fraction, 1);
  assert.equal(dailyProgress({ 5: 3 }, 5, 30).fraction, 0.1);
});

test('stored goals snap to 10..100 even for absurd values', () => {
  assert.equal(clampDailyGoal(Number.MAX_SAFE_INTEGER), MAX_DAILY_GOAL);
  assert.equal(clampDailyGoal(-1e12), MIN_DAILY_GOAL);
  assert.equal(clampDailyGoal(15), 20);
});

// ---- backup import must behave like the app's decodeBackup (PE-3, WB-1) ----
import { StudyController, createMemoryStore } from '../src/controller.js';
import { buildDeck } from '../src/content.js';

const card = (id) => ({ id, mode: 'article', prompt: id, context: null, choices: ['a', 'b'], correctChoice: 'a', explanation: '', shuffleChoices: false, hint: null });
const deck = { article: [card('a1'), card('a2')], preposition: [card('p1')], plural: [card('l1')], preterite: [card('v1')], errors: [card('e1')] };
const fresh = () => new StudyController(deck, createMemoryStore(), () => new Date(2026, 9, 24, 10).getTime());
const good = (extra = {}) => ({ app: 'german-quiz-web', version: 1, progress: {}, history: {}, dailyGoal: 20, ...extra });

test('a backup whose progress or history is null or a list is refused, not half-imported', () => {
  for (const bad of [{ progress: null }, { history: null }, { progress: [] }, { history: [1, 2] }, { progress: 'x' }]) {
    const c = fresh();
    assert.throws(() => c.importData(good(bad)), /not a German Quiz backup/, JSON.stringify(bad));
    assert.deepEqual(c.progress, {}, 'nothing was replaced');
  }
});

test('import drops progress entries whose key differs from the card id and history counts that are not positive', () => {
  const c = fresh();
  const p = (id) => freshProgress(id);
  c.importData(good({ progress: { a1: p('a1'), a2: p('zzz') }, history: { 20000: 5, 20001: 0, 20002: -3, 20003: 'x' } }));
  assert.deepEqual(Object.keys(c.progress), ['a1']);
  assert.deepEqual(c.history, { 20000: 5 });
});

test('a backup from a newer format is refused', () => {
  const c = fresh();
  assert.throws(() => c.importData(good({ version: 2 })), /newer|not a German Quiz backup/);
});

test('the imported goal is snapped onto the grid, and a missing goal keeps the current one', () => {
  const c = fresh();
  c.importData(good({ dailyGoal: 47 }));
  assert.equal(c.store.loadGoal(), 50);
  c.importData(good({ dailyGoal: undefined }));
  assert.equal(c.store.loadGoal(), 50);
});

// REQ PE-3 FS-4 (2026-12-14 review): the backup carries the progress of FSP cases like any other card.
test('a backup round-trip keeps the progress of a played FSP case and its step count for the day', () => {
  const fspCase = { id: 'x1', area: 'Kardiologie', title: 'Brustschmerz', diagnosis: 'D', patient: 'P', steps: [
    { part: 1, section: 'S', situation: 'Szene', options: ['a', 'b', 'c', 'd'], answer: 1, feedback: ['n', 'Richtig', 'n', 'n'], reply: null }] };
  const make = () => new StudyController(buildDeck([], [], [], [], [fspCase]), createMemoryStore(), () => 5 * 86_400_000 + 1000, { x1: fspCase });
  const from = make();
  let s = from.startSession('fsp');
  let r = from.startCase(s);
  r = from.pickInCase(r, 1);
  r = { ...r, stepIndex: 1 };
  s = from.finishCase(s, r);
  assert.equal(s.lastAnswer.correct, true);
  const to = make();
  to.importData(JSON.parse(JSON.stringify(from.exportData())));
  assert.deepEqual(to.progress['fsp:x1'], from.progress['fsp:x1']);
  assert.equal(to.dailyProgress().answered, 1);
});

// REQ PE-3 (issue #4): an entry the scheduler cannot read would leave every queue without a word.
import { freshProgress, SCHEDULER, SUSPENSION_MILLIS, DAY_MILLIS } from '../src/domain.js';

test('import leaves out progress entries with invalid fields, counts them, and their cards stay in the queue', () => {
  const valid = freshProgress('a1');
  const bad = [
    { cardId: 'a2' },
    { ...freshProgress('a2'), phase: 'FOO' },
    { ...freshProgress('a2'), dueAtMillis: 'x' },
    { ...freshProgress('a2'), intervalDays: null },
    { ...freshProgress('a2'), easeFactor: Infinity },
    { ...freshProgress('a2'), firstSeenAtMillis: 'yesterday' },
    { ...freshProgress('a2'), removed: 'false' },
    { ...freshProgress('a2'), phase: 'REVIEW', dueAtMillis: 1e300 },
    { ...freshProgress('a2'), phase: 'REVIEW', dueAtMillis: 8e15 },
    { ...freshProgress('a2'), suspendedUntilMillis: 1e300 },
    null,
  ];
  for (const entry of bad) {
    const c = fresh();
    const result = c.importData(good({ progress: { a1: valid, a2: entry } }));
    assert.deepEqual(result, { skipped: 1 }, JSON.stringify(entry));
    assert.deepEqual(Object.keys(c.progress), ['a1']);
    assert.equal(c.startSession('article').queue.length, 2, JSON.stringify(entry));
  }
});

test('a backup made by the app itself is imported with nothing left out', () => {
  const from = fresh();
  let s = from.startSession('article');
  s = from.advance(from.answer(s, 'a'));
  from.suspendCurrentCard(s, 'PERMANENT');
  const to = fresh();
  assert.deepEqual(to.importData(JSON.parse(JSON.stringify(from.exportData()))), { skipped: 0 });
  assert.deepEqual(to.progress, from.progress);
});

test('the latest times the app itself can write are accepted', () => {
  const c = fresh();
  const now = c.clock();
  const entry = {
    ...freshProgress('a1'), phase: 'REVIEW', dueAtMillis: now + SCHEDULER.maximumIntervalDays * DAY_MILLIS,
    suspendedUntilMillis: now + SUSPENSION_MILLIS.ONE_MONTH,
  };
  assert.deepEqual(c.importData(good({ progress: { a1: entry } })), { skipped: 0 });
});
