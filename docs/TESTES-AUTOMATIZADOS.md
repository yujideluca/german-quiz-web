# Automated bug-finding tests: German Quiz (web)

Last reviewed: 6c64627 2026-12-14 (update review; the commit is the base the new tests were written on)
Created by the skill `gerar-teste-automatizado` (create mode). Requirements live in the app's catalogue (`~/dev/QuizApp/docs/REQUIREMENTS.md`); the web twin must behave like the app (WB-1).

## Analysis summary
Plain ES modules without a build step. `domain.js` (scheduler, grader, queue, session, calendar, search) is pure and checked against the app's shared conformance vectors; `controller.js` is the application service (progress, backup); `store.js` is localStorage; `app.js` is the UI. The existing suite (74 tests) covers the domain and the shared vectors. Risks by cost of error: lost or corrupted progress through a backup import, and behaviour that drifts from the app. This review compared the web's backup import with the app's `decodeBackup`, and the search and bar edge cases with the app's fixes.

## Test matrix (`tests/bughunt.test.js`, 7 tests)
| Requirement | Scenario | Expected |
|---|---|---|
| MG-1 | search "strasse" finds "Straße"; "STUHLE" finds "Stühle" | found |
| DG-2 | bar fraction for goal 0 | 0 without answers, 1 with answers, never NaN |
| DG-1 | stored goal `MAX_SAFE_INTEGER`, -1e12, 15 | 100, 10, 20 |
| PE-3 | backup with `progress` or `history` null, a list or a string | refused, nothing replaced |
| PE-3 | key differs from card id; history counts 0, -3, "x" | dropped |
| PE-3 | backup of a newer format | refused |
| PE-3 | imported goal 47; missing goal | snapped to 50; current kept |

## Update 2026-12-14 (since 39b77ce)
New code since the last review: the sixth mode FSP-Fälle (`src/fsp.js`, `fspCaseCard`, `StudyController.startCase/pickInCase/finishCase`, `answer`'s grade override), `vocab/fsp_cases.json` (58 cases), the Fehler finden pool. `tests/fsp.test.js` (274 lines, added with the port) already covers the case template, grading thresholds, the run state machine, the scheduler effects and FS-7; it was read and not rewritten. Gaps found and closed:

| Requirement | Scenario | Expected | Priority |
|---|---|---|---|
| WB-1 | every file the page loads (src modules, i18n files, vocab lists named in `app.js`, index/style/manifest) is in the service worker's `FILES`; every entry exists; `VERSION` is a bumpable constant | no file missing offline | high (the FSP port added a module and a 2 MB list to the list by hand) |
| PE-3 FS-4 FS-7 | export a played FSP case, import it into a fresh controller | progress of `fsp:<id>` and the step count for the day survive | medium |

Files: `tests/offline-cache.test.js` (3 tests), `tests/bughunt.test.js` (+1 test). Mutants planted by hand (no mutation tool): removing `src/fsp.js` from `FILES` fails the offline-cache test; letting `finishCase` count an answer (`countsAnswer` true) fails 3 tests. Both mutants were reverted. Observed result: `npm test` 104 pass, 0 fail (97 before). Not covered, as before: `app.js`, `store.js` and the service worker's runtime behaviour (need a browser).

Hypotheses recorded as issues, not tests (they would change behaviour): german-quiz-web#3 (boot needs the 2 MB cases file), #4 (import keeps progress entries with invalid fields; probe on the real code left 482 of 484 cards in the queue). #4 is fixed and tested since 2026-12-23 (below).

## Update 2026-12-23 (since 6c64627)
Fixes for issues #4 and #5 and for blocked storage, then the findings of an independent review of them. `store.js` now has tests with a fake storage.

| Requirement | Scenario | Expected | File |
|---|---|---|---|
| FS-4 | score of a case without steps | 0, not NaN (#5) | `fsp.test.js` |
| PE-3 | import of progress entries with a missing or wrong field, or a time later than the app can write | left out and counted; the card stays in the queue (#4) | `bughunt.test.js` |
| PE-3 | the latest times the app can write; a backup made by the app | nothing left out | `bughunt.test.js` |
| WB-1 | storage blocked, or its property throws | runs from memory, not persistent | `store.test.js` |
| WB-1 | one refused write, start-up check or reset, then a successful write | held-back values are stored, persistent again | `store.test.js` |
| PE-2 | stored progress or history is not a JSON map | copied under a second key before any write, reported once; a later copy does not replace an earlier one; no overwrite while the copy is refused | `store.test.js` |
| LG-1 | the new notices in en, de, pt, es | present | `i18n.test.js` |

Observed: `npm test` 126 pass, 0 fail. `app.js` has no automated test; the notices were checked by hand in headless Chrome.

## How to run
`npm test` (Node 22+), or `tools/pipeline-check.sh` for the full measurement.

## Results (observed, 2026-10-24)
Before the fixes 3 of the new tests failed (import) and the search and bar tests failed on the old code; after the fixes 81 tests pass, 0 fail. No mutation tool is installed; the failing-before / passing-after pairs are the evidence.

## Coverage
Not measured.

## Defects found (included in the standalone web maintenance release, 2026-10-26)
1. **Backup import accepted garbage.** `importData` only checked `typeof ... === 'object'`, which is also true for `null` and arrays, and copied the data unfiltered. A damaged file could crash the app later or replace good progress with entries under the wrong card id or with non-positive history counts; the app's `decodeBackup` drops them. Fix: same filtering and a refusal of a newer format.
2. **Search did not fold the sharp s** ("strasse" did not find "Straße"), as in the app (decided by Giovanni). Fix in `foldForSearch`.
3. **The daily bar fraction was NaN for a goal of 0** (`0/0`). Fix: empty without answers, full with any.

## Limitations and residual risks
The UI (`app.js`) and the service worker's runtime behaviour are not covered by these tests (they need a browser); `store.js` is tested with a fake storage, not with a browser's own. Only boundary cases were added.

## Recommendations
1. Run the app's backup files through the web's import in a test (a shared fixture, like the conformance vectors).
2. Done 2026-12-23: `tests/store.test.js` uses a fake storage that throws (private mode, full quota).
