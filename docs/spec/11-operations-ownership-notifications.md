# 11 — Operations, ownership, notifications and interface fixes

Source: SPEC v0.11 §11 (incl. "Reminder — Q14").

## Ownership — A/ACCOUNT-OWNER

- The client holds the cloud service accounts, backups and recovery means.
- An ownership table is required for every chosen service: Supabase, Cloudflare,
  GitHub, Gmail sender, secret rotation, VAPID, backup keys, URL and reset link.
- **Accounts are not created as part of the specification work.** A temporary,
  minimal developer permission, its revocation and an independent ownership check are
  proposed acceptance conditions; never pass secrets into a document or chat.
  Ownership confirmation is not proof of actual access.
- The client independently reactivates a paused project using a Hebrew guide. The
  learner's email-only recovery link is kept; the owner's provider sign-in is
  separate; no dependency on a developer password.
- Real SMTP test: link expiry / reuse, mail scanner, opening on another device,
  revoking the app password.
- Restore requires checking URL/JWT/Auth/RLS, not just counts. Never promise a
  transition window when the provider account is lost.

## Reminders — A/Q14

- **A phone reminder at the fixed time when today's plan is not complete, even if she
  has not yet entered the site.** A late reminder is relevant only until the end of the
  same local day. Never promise delivery at the exact second.
- Scheduling by `Asia/Jerusalem`; a day+device id to prevent duplicates; a last check
  before dispatch; TTL until the next local midnight per clock and DST (not a fixed 24
  hours); a check on receipt against the validity date.
- No new reminder after the plan is completed.
- When there is no `daily_plan` because she has not entered, judge the day as not
  completed from the learning calendar — do not create a duplicate plan or ignore it.
- Push success is not proof of display.
- Tested: time change, DST, completion just before dispatch, completion between
  dispatch and display, permission denied, network return after midnight, and no plan.
- Never promise cancelling a notification already delivered.

### Reminder — Q14 detail

- No plan created yet for today: the server infers from the approved day calendar that
  learning has not started and sends one phone reminder on time if not completed.
- Do not send a reminder when only waiting that is not learner action remains.
- Before re-sending check completion and time. Idempotency id = learner + local day +
  a stable logical target-phone identity that is **not** `subscription_id`; replacing a
  subscription does not reset the receipt; TTL derived from the nearest midnight.
- On arrival at the device verify the date and check current completion if possible. If
  it cannot be verified at delivery, there is no promise to cancel an already-sent
  notification; the feasibility check must define the race boundary, logging and
  mitigation, with no delivery promise when the phone is off or the provider paused.
- **Never send after midnight a message for the previous day.**
- Real Android test, including DST days, revoked permission, replaced subscription,
  network return at 23:59 and after 00:00.

## Prototype fixes found in source review

Prototype 0.2 stays historical. In v0.3: the listening code increments a counter in
`onend`, not on failure; simulation state is kept in a separate key and loaded after
init; `go()` moves focus and `render()` sets `lang=en` on `.en` elements. These are
fixes found by source review; there is no product PASS evidence. Remaining: false save
report if localStorage fails, a reset that does not delete the simulation key, no
Android/TalkBack verification, realistic assets and full server states. §14 tests
define the continuation. No change to the approved design preferences. The approved
HTML was not changed in round 0.9; its code is attached in full (Appendix C).
