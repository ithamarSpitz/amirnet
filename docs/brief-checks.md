# Brief-check record

`harness brief-check` runs on Codex only. When Codex is out of quota, the operator may
approve a substitute read-through with another provider, using the harness's own
`readthrough_prompt` and `parse_readthrough`/`compare_readthrough`.

## Sprint 4 (2026-12-11)

Codex weekly limit 99% until 2026-12-13; reset credit kept unused. Operator approved a
substitute read-through with agy (`gemini-4-hydrogen-high`, plan mode). Headless agy
refuses shell commands without an allow rule, so the relevant repository files were
given inline and agy used no tools.

| Task | Verdict | Questions and answers |
|---|---|---|
| S04-T1 | OK, reads as intended | none |
| S04-T2 | one question | Missing or empty migrations dir? → it is a problem; only top-level `.sql` files are checked (Decision 1). |
| S04-T3 | OK, reads as intended | none |
| S04-T4 | four questions | Which local checks → the CI list (Decision 4); rate-limit numbers → keep defaults and record them (5); rollback → revert on `main`, push, re-run Deploy (6); smoke test → operator OK, test user deleted afterwards (7). |
| S04-T5 | five questions (fresh Claude reader, `claude -p`, plan mode, read-only tools; agy out of quota) | Missing `t()` key → also fail on `[[`; act warnings may be ignored; clock unpinned, every weekday selected; no test ids, query by role/label/`t()`; repeated fatigue question → answer again plus `it.todo` (Decision 4). |

### Same-provider reviews (DEC-29)

Operator approved on 2026-12-11 running sprint 4 on Claude only (agy, Codex and Cursor
out of quota). Every review in which Claude reviewed Claude's work is listed here. A Codex
cross-provider re-review of the merged sprint 4 diffs is required before any go-live
step.

| Task | Implementer | Reviewer | Codex re-review |
|---|---|---|---|
| S04-T1 | claude | claude (Cursor tried first, out of quota) | pending (Sunday 2026-12-13) |
| S04-T5 | claude | claude (Cursor tried first, out of quota; 2 attempts) | pending |
| S04-T2 | claude | claude | pending |
| S04-T3 | claude | claude | pending |
| S04-T4 | claude | claude | pending |

## Sprint 5 (2026-12-11)

Codex and agy out of quota; operator approved Claude for writing and reviewing this
sprint, with all content `pending_cross_provider` until the Codex review. Read-through by
fresh Claude readers (`claude -p`, plan mode, read-only tools) on T1, T2, T3 (template
for T4–T7), T8 and T9. Dependency-only questions count as passed; the rest are answered
in the briefs.

| Task | Verdict | Answers |
|---|---|---|
| S05-T1 | 3 questions | state location either way; sign-up also asks; no midnight reset (Decision 4) |
| S05-T2 | 5 questions | batch id `story` rejected; `packId` `country-<id>`; empty stations dropped; `countryId` and `version` checks (Decision 6) |
| S05-T3..T8 | 5 + 5 questions | short POS codes in ids; `too_basic` rare; offsets end-exclusive; match families; `over_cap` for ch-b06 (Decision 7) |
| S05-T9 | 6 questions | up to 30 stations in c4; inflected lemmas; passages use 3+; adjacency within a station (Decision 5) |

### Same-provider reviews (DEC-29)

| Task | Implementer | Reviewer | Codex re-review |
|---|---|---|---|
