# 09 — Delivery gates

Source: SPEC v0.11 §9, §9.1.

- The matrix contains acceptance scenarios; a full mapping to runnable tests is not
  yet done.
- Before developing a service-dependent component: verify the free plan, access,
  quality, licence and quota.
- Before delivery: complete and checked content, approved UI, state tests, security,
  backups, reminders, benchmark results, the six-hours scenario and cost limits.
- Monitoring in use: question inventory, storage, provider validity, reports and exam
  versions.
- There is no "zero faults" requirement that can be proven in advance; define risks
  and system behaviour in advance.
- `REVIEW.md` lists blockers and undecided questions. (In this repository:
  `docs/decisions.md` and the open-items list.)
- Do not start building the product on this draft as if finally approved.

## §9.1 Evidence stages and authority — B12

| Stage | Scope |
|---|---|
| **P0** pre-implementation | requirements contract, dependency graph, capacity calculation, licensing, measurement protocol |
| **P1** isolated component trial with synthetic data | vault, AI, backup, push, SMTP, content pilot, load |
| **P2** integration | data contracts, security, sync, scheduling, UI; only after the P0/P1 blockers the component depends on are closed |
| **P3** release acceptance | whole route ready, full product, device tests, independent operation |

- Never require a product PASS to allow a component trial. A local PASS is not a cloud
  or product PASS.
- Every test has stage, version, requirement source, entry condition, input, expected,
  observed, authority, evidence and status `NOT RUN / PASS / FAIL / BLOCKED`.
- Full mapping of the 112 requirements to every positive and negative test is still
  missing; an id range is not coverage evidence.
- V09-T06 is checked by the authority source for each state (client, server or
  combination), not "real server" for every fault.
