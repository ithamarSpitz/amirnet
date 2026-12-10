# Background Appendix E — Response to the second review (v0.10, historical)

Source: SPEC v0.11 Appendix E (lines 2676–2776). **Historical.** Full translation.
Current decisions are in Appendix A (`docs/spec/A-findings-acceptance-decisions.md`).

## E.1 Evidence and limits

Source 0.9 SHA-256 `c6d483ccadf3c31f6b574b6e9b99449e22c37fa9d448c4d40b745ae767ae137e`;
second report `da8bdbd4bca26fbddef09497b968479da00b48c6c8d087bd24f4a428931a67fa`. Source
identity matches the report exactly. KV documentation and NITE pages M4–M6 were rechecked;
the other report sources remain the reviewer's reported evidence, not new external
verification. Time, inventory-risk, sample and quota calculations were reproduced
independently; the three historical models and the demo were not re-run. No exam corpus
used. No prototype code change or product development.

## E.2 Matrix of the 22 original findings

| ID | Decision in round 0.10 | Required closure |
|---|---|---|
| A01 | sufficient in the spec | AUD-T01, actual licensing |
| A02 | open for measurement | pilot §13.5, preparation path |
| A03 | partial; §12.1 extended | AT2-08, gold and raters |
| A04 | open; B01/B07 | AT2-01/02, Q15 |
| A05 | KV candidate fix rejected in its original form | AT2-01, CAS, alternative |
| A06 | partial; B06 | AT2-03/04, alternative backup |
| A07 | sufficient in the spec | DEC-T04, server wait only |
| A08 | listening/writing details verified; future effectivity open | §2.1, profile at the date |
| A09 | partial; extended exposure log | AUD-T09, calibration |
| A10 | open for measurement | AT2-05, queue and capacity |
| A11 | open for measurement | AT2-08, permissions |
| A12 | partial; critical path | §13.2.1, combined model |
| A13 | open for decision and test | Q16, AUD-T13 |
| A14 | open for measurement | DEC-T09/10, target identity |
| A15 | partial; slot identity | B05, race |
| A16 | sufficient in the spec | transfer pilot |
| A17 | open; reported demo failure | V09-T02–05 |
| A18 | partial; full traceability missing | AT2-10 |
| A19 | sufficient in the spec; B10 extension | AUD-T19 |
| A20 | partial; denominators defined as a candidate | AUD-T20, calibration |
| A21 | sufficient for online submission; B08 | AUD-T21, disconnection |
| A22 | open for measurement | AT2-03/06, real inventory |

## E.3 Matrix of the 14 new findings

| ID | Decision | Handling | Required evidence |
|---|---|---|---|
| B01 | accepted; verified in docs | §10.1 alternatives, no vault chosen | AT2-01/02 |
| B02 | accepted subject to assumptions | §13.2.1 DAG | 7 countries / 27 days scenario |
| B03 | accepted in calculation; number of strata E | §12.1 sample | AT2-08 |
| B04 | accepted as sensitivity only | §13.3 route-level reserve | AT2-06, consumption measurement |
| B05 | accepted as a planning risk | §10.1 canonical identity | race before allocation |
| B06 | accepted; blocker | §10.1–2 external manifest / quarantine | AT2-03 |
| B07 | accepted as a privacy risk | §10.1 envelope and feedback | AT2-02 |
| B08 | accepted | §5.4 a draft is not evidence | X2-01/02 |
| B09 | accepted per the reviewer's run | §14.4 future demo fix | V09-T03/05 |
| B10 | accepted | §2.1 versions / withdrawal | AT2-07 |
| B11 | accepted; ordering rule E | §5.3 slot types | debt fixture 60/10 minutes |
| B12 | accepted | §9.1 evidence stages | AT2-10 |
| B13 | accepted; reported hash | §14.6 claim correction | separate extraction and hashes |
| B14 | accepted as a security risk | §10.1 role matrix | two synthetic identities |

## E.4 Independent sensitivity calculations

Every start date is illustrative; a morning exam excludes the exam day. 1 h/day until end of
January, 6 h after, every day available, before breaks/debts/absences; the simulation
exception is not included. The countries column is an optimistic bound floor(days/4)
assuming 96 consecutive hours per new country — not a route target.

| Start | Hours to 28 Feb | Country ceiling | Hours to 31 Mar | Country ceiling |
|---|---:|---:|---:|---:|
| 2026-12-09 | 216 | 20 | 402 | 28 |
| 2027-01-01 | 193 | 14 | 379 | 22 |
| 2027-01-15 | 179 | 11 | 365 | 18 |
| 2027-02-01 | 162 | 6 | 348 | 14 |
| 2027-02-15 | 78 | 3 | 264 | 11 |
| 2027-03-01 | not possible | — | 180 | 7 |

Arithmetic reproduction code (standard library; not product code), copied verbatim:

```python
from math import comb, ceil, log
from datetime import date, timedelta
for n in (6,8,10,12):
    q=sum(comb(n,k)*.8**k*.2**(n-k) for k in range(4))
    print(n, q, 1-(1-q)**90)
for alpha in (.05,.05/12):
    a,b=ceil(log(alpha)/log(.98)),ceil(log(alpha)/log(.95))
    print(a,b,6*(a+b),6*(ceil(a/.9)+ceil(b/.9)))
for start in (date(2026,12,9),date(2027,1,1),date(2027,1,15),date(2027,2,1),date(2027,2,15),date(2027,3,1)):
    for end in (date(2027,2,28),date(2027,3,31)):
        days=(end-start).days
        if days<0: print(start,end,'impossible'); continue
        print(start,end,sum(1 if start+timedelta(days=i)<date(2027,2,1) else 6 for i in range(days)),days//4)
```

## E.5 New tests and status

All AT2-01–10 and X2-01–09 from the second report are accepted as candidate tests; full text
in Appendix F §§10–11. All are NOT RUN in the product. AT2-01/02/03/04/05/08: P1 synthetic
component then P2/P3 integration; AT2-06: P0 graph and P3 full manifest; AT2-07: P2/P3;
AT2-09: P2/P3 device; AT2-10: P0 traceability then P3 evidence. Add fixtures B05 (two
requests before allocation), B11 (60-minute debt / 10 available), B14 (negative permission
matrix), B02 (7 countries / 27 days), B01 (59 seconds), B13 (source/embedding hashes). No
full mapping yet. Never mark PASS on documentation or demo.

## E.6 Open questions and next steps (historical 0.10 state; the first three were decided in 0.11, see Appendices A and G)

- Q15: may reopening an encrypted draft after an offline close wait for connectivity? The
  offline save itself is already approved.
- Q16 / ACCOUNT-OWNER: who holds the accounts, sender mailbox, backups and recovery means?
  Never hand over secrets.
- Q17: latest useful start date relative to the exam window; if unknown, keep scenarios.
- Q08: country route / story / final assets to be shown in code mock-ups after computing the
  window; no need to choose now without alternatives.
- Target institution only if an institutional determination is required; 134+ stays a
  personal target.
- If an alternative backup does not meet the RPO, show the consequence (progress approval
  stops) and decide before choosing; do not weaken Q13.

Work order: window and resource measurement; route graph and a representative original
content pilot; gold protocol and isolated vault/restore tests; data and permission
contracts; architecture choice only after evidence. Do not start full development. No proof
of editor/rater, provider, content or device availability.

## E.7 Sources re-verified

- https://developers.cloudflare.com/kv/api/write-key-value-pairs/ (minimum 60 seconds for
  both expiry kinds, 9 Dec 2026)
- https://www.nite.org.il/other-tests/amirnet/practice-test/lecture-conversation-and-questions/
- https://www.nite.org.il/other-tests/amirnet/practice-test/listening-text-continuation/
- https://www.nite.org.il/other-tests/amirnet/practice-test/writing-task-verbal-prompt/

The three NITE pages were checked for instructions only; no questions copied. Other
Appendix F sources were not re-checked in this round.
