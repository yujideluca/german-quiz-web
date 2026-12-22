# German Quiz (web): design and development decisions

Minimal on purpose: it holds the decision log the maintenance review needs. The rest of the design (diagrams, containers)
is not written yet and is tracked as issue #2; until then see `README.md` (modules and rules) and ADR-0006 and ADR-0014
of the Android app (`~/dev/QuizApp/docs/adr/`).

Last updated: 2026-12-22

## Decision log

Newest first. **Type** is the ISO/IEC/IEEE 14764 maintenance category: *corrective*, *adaptive*, *perfective*,
*preventive* or *initial*.

| Date | Type | Decision | Why |
|---|---|---|---|
| 2026-12-22 | Adaptive | **pipeline-check v0.9.0 and the code-structure rules** (Giovanni's decision of 2026-12-22): the four rules are in `CLAUDE.md`, every limit in `pipeline-check.toml` says which damage it prevents; the file-length limit only warns (`warn_only = true`; his words: "nur Warnung"); `[code_rules]` is on. | A failure must not pass as a result, and code is divided where the work divides it. |
| 2026-12-14 | Preventive | **Monthly architecture review** (due 2026-11-22, run late): pipeline-check v0.8.0, local mode, report of 2026-12-14: 0 falhas, 0 avisos, 0 pulados (7 checks ok); 2 new proposals, created as german-quiz-web#3 and #4 (both P3, hypotheses that wait for Giovanni); issues #1 (obsolete, protection is now on) and #2 (no full DESIGN.md) already existed. Bug-finding tests updated: `tests/offline-cache.test.js` (the service worker caches every file the page loads) and a backup round-trip of FSP progress in `tests/bughunt.test.js`; record `docs/TESTES-AUTOMATIZADOS.md`. No application code changed, nothing deployed | Monthly review standard (ADR-0013): the program measures, the skill judges |
