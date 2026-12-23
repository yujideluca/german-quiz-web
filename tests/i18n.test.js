// REQ LG-1 WB-1
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRINGS } from '../src/strings.js';
import {
  createTranslator, resolveLanguage, translateExplanation, translateHint, weekdayLetters, monthShort, NO_CONTENT_TRANSLATIONS,
} from '../src/i18n.js';

const LANGS = ['en', 'de', 'pt', 'es'];
const placeholders = (text) => [...new Set(text.match(/\{\d+\}/g) ?? [])].sort().join(',');
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('every language has the same keys and placeholders as English', () => {
  for (const lang of LANGS.slice(1)) {
    assert.deepEqual(Object.keys(STRINGS[lang]).sort(), Object.keys(STRINGS.en).sort(), lang);
    for (const [key, en] of Object.entries(STRINGS.en)) assert.equal(placeholders(STRINGS[lang][key]), placeholders(en), `${lang}/${key}`);
  }
  for (const lang of LANGS) assert.ok(Object.values(STRINGS[lang]).every((s) => s.trim() !== ''), `${lang} has a blank string`);
});

test('system language follows the browser list, falls back to English, and an explicit choice wins', () => {
  assert.equal(resolveLanguage('SYSTEM', ['pt-BR', 'en']), 'pt');
  assert.equal(resolveLanguage('SYSTEM', ['fr-FR', 'de-AT']), 'de');
  assert.equal(resolveLanguage('SYSTEM', ['fr-FR']), 'en');
  assert.equal(resolveLanguage('SYSTEM', []), 'en');
  assert.equal(resolveLanguage('es', ['de']), 'es');
  assert.equal(resolveLanguage('klingon', ['de']), 'de');
});

test('the translator fills placeholders, picks plural forms and falls back to English', () => {
  const de = createTranslator('de');
  assert.equal(de('home_study', 7), 'Lernen (7)');
  assert.equal(de.plural('calendar_days', 1), '1 Tag');
  assert.equal(de.plural('calendar_days', 3), '3 Tage');
  assert.equal(createTranslator('pt')('mode_preterite_title'), 'Pretérito');
  assert.equal(createTranslator('xx')('common_done'), 'Done');
  assert.equal(createTranslator('de')('no_such_key'), 'no_such_key');
});

test('calendar names follow the language', () => {
  assert.equal(weekdayLetters('en').length, 7);
  assert.equal(weekdayLetters('en')[0], 'M');
  assert.match(monthShort('de', 9), /^Okt/);
  assert.match(monthShort('pt', 9), /^out/);
});

test('every error type, rule and hint in the data has a translation in every language', () => {
  const errors = json('../vocab/errors.json');
  const preps = json('../vocab/prepositions.json');
  for (const lang of ['de', 'pt', 'es']) {
    const tr = json(`../i18n/${lang}.json`);
    for (const e of errors) {
      assert.ok(tr.errorTypes[e.errorType], `${lang} type ${e.errorType}`);
      assert.ok(tr.rules[e.rule], `${lang} rule ${e.id}`);
    }
    for (const p of preps.filter((x) => x.hint)) assert.ok(tr.hints[p.hint], `${lang} hint ${p.hint}`);
  }
});

test('an error explanation keeps the German sentence and translates type and rule', () => {
  const tr = json('../i18n/pt.json');
  const rule = 'An action or process takes werden + Partizip II ("wird benutzt"); sein + Partizip II only describes a finished state.';
  const text = `✓ Meiner Ansicht nach wird Plastik benutzt\n\nPassive: werden, not sein: ${rule}\nRedemittel: Meiner Ansicht nach`;
  const shown = translateExplanation(tr, text);
  assert.ok(shown.startsWith('✓ Meiner Ansicht nach wird Plastik benutzt\n\n'));
  assert.ok(shown.includes('Passivo: werden, não sein: Uma ação ou processo usa werden'));
  assert.ok(shown.endsWith('\nRedemittel: Meiner Ansicht nach'));
});

test('text without a translation is shown unchanged', () => {
  const plain = 'der Tisch  ·  Plural: die Tische';
  assert.equal(translateExplanation(NO_CONTENT_TRANSLATIONS, plain), plain);
  assert.equal(translateHint(NO_CONTENT_TRANSLATIONS, 'talk about a topic'), 'talk about a topic');
  assert.equal(translateHint(json('../i18n/de.json'), 'talk about a topic'), 'über ein Thema sprechen');
});
test('FSP texts exist in every language and an Android %% shows as one %', () => {
  for (const lang of ['en', 'de', 'pt', 'es']) {
    const t = createTranslator(lang);
    for (const key of ['mode_fsp_title', 'mode_fsp_instruction', 'fsp_part_1', 'fsp_part_2', 'fsp_part_3', 'fsp_step', 'fsp_try_again',
      'fsp_continue', 'fsp_result_title', 'fsp_result_passed', 'fsp_result_failed', 'fsp_result_part', 'fsp_diagnosis']) {
      assert.notEqual(t(key), key, `${lang} ${key}`);
    }
    assert.ok(!t('fsp_result_failed', 70).includes('%%'), lang);
  }
  assert.equal(createTranslator('en')('fsp_result_passed', 85), 'Passed: 85% right at the first try');
  assert.equal(createTranslator('de')('fsp_result_failed', 70), 'Nicht bestanden: 70 % beim ersten Versuch richtig (80 % nötig)');
});

test('the storage notice and the count of left-out backup entries exist in every language', () => {
  for (const lang of LANGS) {
    const t = createTranslator(lang);
    for (const key of ['web_storage_blocked', 'web_storage_damaged']) assert.notEqual(t(key), key, `${lang} ${key}`);
    for (const count of [1, 3]) assert.match(t.plural('web_backup_skipped', count), new RegExp(`\\b${count}\\b`), lang);
    assert.notEqual(t.plural('web_backup_skipped', 1).replace('1', ''), t.plural('web_backup_skipped', 3).replace('3', ''), lang);
  }
  assert.equal(createTranslator('de').plural('web_backup_skipped', 2), '2 ungültige Einträge wurden ausgelassen.');
});
