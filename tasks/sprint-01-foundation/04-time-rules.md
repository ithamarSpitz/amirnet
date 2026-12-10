---
id: S01-T4
stage: 3
model_class: worker
timeout_minutes: 30
review: true
allow_protected: false
depends_on:
  - S01-T2
allowed_paths:
  - src/core/time.ts
  - src/core/time.test.ts
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
  - docs/spec/11-operations-ownership-notifications.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

`src/core/time.ts` gives every other rule one tested answer for the Israel study day,
elapsed-time windows and the next local midnight, correct across daylight-saving changes.

## Background

The spec stores events in UTC, plans the study day and reminders in `Asia/Jerusalem`,
and measures delayed checks in elapsed time; the device clock never decides a gate
(`docs/spec/05-algorithms.md` §5.4, DEC-23 in `docs/decisions.md`, edge case X2-09).
Reminders expire at the next local midnight, not after a fixed 24 hours
(`docs/spec/11-operations-ownership-notifications.md`, Q14). The service period, when a
regular day is about one hour, lasts until the end of January 2027
(`docs/spec/03-learner-journey-and-planning.md` §3.2). Israel daylight saving time in 2027
starts on Friday 2027-03-26 at 02:00 local (UTC+2 → UTC+3). `src/core` must stay pure:
functions take instants as arguments and never read the current time.

## Decisions (do not reopen)

1. Export `STUDY_TZ = "Asia/Jerusalem"` and `SERVICE_PERIOD_LAST_DAY = "2027-01-31"`.
2. Export `localDay(instant: Date, tz: string = STUDY_TZ): string` returning
   `YYYY-MM-DD` for that instant in `tz`, using `Intl.DateTimeFormat` only (no date
   library).
3. Export `elapsedHours(from: Date, to: Date): number` (may be negative) and
   `isAtLeastHoursAfter(earlier: Date, later: Date, hours: number): boolean`, true when
   `later - earlier >= hours * 3_600_000` ms.
4. Export `nextLocalMidnight(instant: Date, tz: string = STUDY_TZ): Date`: the first
   instant strictly after `instant` at which the local date in `tz` changes. It must be
   correct on DST-change days.
5. Export `isServicePeriod(day: string): boolean`, true when `day <=
   SERVICE_PERIOD_LAST_DAY` (string comparison of `YYYY-MM-DD`).
6. No `Date.now()`, `new Date()` without arguments, or other ambient clock reads in
   `src/core/time.ts`.

## Acceptance criteria

1. `src/core/time.test.ts` shows `localDay(new Date("2026-12-25T22:30:00Z"))` is
   `2026-12-26` and `localDay(new Date("2026-12-25T21:59:59Z"))` is `2026-12-25`.
2. The tests show `nextLocalMidnight(new Date("2026-12-26T08:00:00Z"))` equals
   `2026-12-26T22:00:00Z`, and on the DST day
   `nextLocalMidnight(new Date("2027-03-26T08:00:00Z"))` equals `2027-03-26T21:00:00Z`.
3. The tests show `isAtLeastHoursAfter` is false for 23:59:59 and true for exactly 24
   hours, and that across the 2027-03-26 DST change 24 elapsed hours are counted in real
   time, not wall-clock hours.
4. The tests show `isServicePeriod("2027-01-31")` is true and
   `isServicePeriod("2027-02-01")` is false.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No new dependencies; no Hebrew characters.
- Do not commit; the harness owns commits.
