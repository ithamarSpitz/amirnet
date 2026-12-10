---
id: S03-T13
stage: 2
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S03-T4
allowed_paths:
  - src/auth/signUp.ts
  - src/auth/signUp.test.ts
  - src/screens/SignUp.tsx
  - src/screens/signup.test.tsx
  - src/locales/he/signup.json
  - src/locales/he/auth.json
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Anyone can create an account with email and password and is signed in straight away,
and the password-reset screen tells users that the person who invited them resets
forgotten passwords.

## Background

DEC-28 in `docs/decisions.md` (user decisions 2026-12-10): open sign-up for people the
user knows; email confirmation is off, so a successful sign-up returns a session and the
user is signed in at once; Supabase reports an already registered address, and the
screen says so and offers sign-in; Auth rate limits are set in the dashboard, not in
code; no CAPTCHA and no privacy notice. DEC-19: no custom SMTP; Supabase's built-in
sender reaches only team members, so the operator resets forgotten passwords on request.
DEC-03: Hebrew only in `src/locales/he/**`. Sprint 2 added the sign-in screen and its
strings in `src/locales/he/auth.json` (the reset form shows `auth.reset.sent` after a
request); S03-T4 made `t()` load every locale file automatically. App wiring of the
sign-up screen comes in S03-T12.

## Decisions (do not reopen)

1. `src/auth/signUp.ts` exports `type SignUpPort = { signUp(c: { email: string;
   password: string }): Promise<{ data: { session: unknown } | null; error: { status?:
   number; name?: string; code?: string; message: string } | null }> }` (a structural
   subset of `supabase.auth`), `MIN_PASSWORD_LENGTH = 8`, and `signUp(port, email,
   password): Promise<"signed_in" | "check_email" | "already_registered" |
   "invalid_email" | "weak_password" | "rate_limited" | "offline" | "error">`.
2. The email is trimmed and lower-cased. A password shorter than 8 returns
   `weak_password` and an email without `@` returns `invalid_email`, both without calling
   the port. Mapping: no error and a non-null session → `signed_in`; no error and no
   session → `check_email` (only if confirmation is ever turned on); code
   `user_already_exists` or `email_exists` → `already_registered`; code `weak_password`
   → `weak_password`; code `email_address_invalid` → `invalid_email`; status 429 →
   `rate_limited`; a thrown error, name `AuthRetryableFetchError` or status 0 →
   `offline`; anything else → `error`.
3. `src/screens/SignUp.tsx` exports `SignUp({ port, onSignedIn, onBack })`: labelled
   email (`type="email"`, `autoComplete="username"`, `dir="ltr"`), password and repeat
   password (`type="password"`, `autoComplete="new-password"`, `dir="ltr"`), a submit
   button enabled only when both passwords match and are at least 8 long and no request
   is pending, and a back-to-sign-in button calling `onBack`. `signed_in` calls
   `onSignedIn()`; `already_registered` shows a message with a sign-in button calling
   `onBack`; every other result shows its own message.
4. New strings go in `src/locales/he/signup.json` (`signup.*`). In
   `src/locales/he/auth.json` change only the text of `auth.reset.sent` to say: if no
   email arrives, ask the person who invited you to reset the password. No other key
   changes.

## Acceptance criteria

1. `src/auth/signUp.test.ts` (fake port): no error with a session gives `signed_in`;
   `user_already_exists` gives `already_registered`; 429 gives `rate_limited`; a thrown
   `TypeError` gives `offline`.
2. A 7-character password or an email without `@` never reaches the port; the email
   reaches it trimmed and lower-cased.
3. `src/screens/signup.test.tsx` (jsdom): submit stays disabled until both passwords
   match with 8+ characters; a `signed_in` result calls `onSignedIn` once.
4. An `already_registered` result shows its message, and its sign-in button calls
   `onBack`.
5. The email and password inputs have `dir="ltr"`; no `.tsx` file contains Hebrew
   characters; `src/screens/SignIn.test.tsx` still passes.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No CAPTCHA, no privacy page, no network in tests, no new dependencies, no secrets.
  Hebrew only in the two locale files above.
- Do not commit; the harness owns commits.
