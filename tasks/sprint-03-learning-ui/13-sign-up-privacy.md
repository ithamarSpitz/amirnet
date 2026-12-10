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
  - src/screens/Privacy.tsx
  - src/screens/signup.test.tsx
  - src/locales/he/signup.json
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

Anyone can create an account with email and password after agreeing to a short Hebrew
privacy notice; the result always says "check your email" for a valid request, so the
screen never reveals whether an address already has an account.

## Background

DEC-28 in `docs/decisions.md` (user decision 2026-12-10): open sign-up replaces the
single-learner model; the account works only after the email link is confirmed; Supabase
Auth rate limits apply (set in the dashboard, not in code); no CAPTCHA for now; a short
Hebrew privacy notice is linked from sign-up and sign-in; sign-up never reveals whether
an account exists. DEC-19: confirmation emails go through custom SMTP configured outside
the app. DEC-17 and DEC-27: each user's data is private under RLS; Supabase region is
the EU (Ireland). DEC-04: no AI. DEC-03: Hebrew only in `src/locales/he/**`. Sprint 2
added the sign-in result codes in `src/auth/auth.ts` (read only); S03-T4 made `t()` load
every locale file automatically. App wiring of these screens comes in S03-T12.

## Decisions (do not reopen)

1. `src/auth/signUp.ts` exports `type SignUpPort = { signUp(c: { email: string;
   password: string; options: { emailRedirectTo: string } }): Promise<{ error: {
   status?: number; name?: string; code?: string; message: string } | null }> }` (a
   structural subset of `supabase.auth`), `MIN_PASSWORD_LENGTH = 8`, and
   `signUp(port, email, password, redirectTo): Promise<"check_email" | "invalid_email" |
   "weak_password" | "rate_limited" | "offline" | "error">`.
2. The email is trimmed and lower-cased. A password shorter than 8 returns
   `weak_password` and an email without `@` returns `invalid_email`, both without calling
   the port. Mapping: no error → `check_email`; code `user_already_exists` or
   `email_exists` → `check_email` (never reveal); code `weak_password` →
   `weak_password`; code `email_address_invalid` → `invalid_email`; status 429 →
   `rate_limited`; a thrown error, name `AuthRetryableFetchError` or status 0 →
   `offline`; anything else → `error`.
3. `src/screens/SignUp.tsx` exports `SignUp({ port, redirectTo, onBack })`: labelled
   email (`type="email"`, `autoComplete="username"`, `dir="ltr"`), password and repeat
   password (`type="password"`, `autoComplete="new-password"`, `dir="ltr"`), a consent
   checkbox whose label links to `#privacy`, a submit button enabled only when consent
   is checked, both passwords match and are at least 8 long, and a back-to-sign-in
   button calling `onBack`. Each result shows its own message; `check_email` replaces
   the form with a "check your inbox" message.
4. `src/screens/Privacy.tsx` exports `Privacy()`: a heading and short sections from
   `t()`: what is stored (email, settings, answers' outcomes without answer text, plans,
   progress), where (Supabase, EU), why (only to run the learner's own study plan), no
   AI, no ads, no sale or sharing, the session kept in the browser, and how to ask for
   deletion. The contact sentence comes from key `privacy.contact`, which holds a
   Hebrew placeholder saying contact details will be added before launch.
5. All UI strings come from `t()` with keys in `src/locales/he/signup.json`
   (`signup.*`, `privacy.*`).

## Acceptance criteria

1. `src/auth/signUp.test.ts` (fake port): success and `user_already_exists` both give
   `check_email`; 429 gives `rate_limited`; a thrown `TypeError` gives `offline`.
2. A 7-character password or an email without `@` never reaches the port; the email
   reaches it trimmed and lower-cased with `emailRedirectTo` set.
3. `src/screens/signup.test.tsx` (jsdom): submit stays disabled until consent is checked
   and both passwords match with 8+ characters; the consent label contains a link to
   `#privacy`.
4. Submitting a new and an already-registered address shows the same check-your-inbox
   text.
5. `Privacy` renders a heading and the `privacy.contact` text; no `.tsx` file contains
   Hebrew characters.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No CAPTCHA, no network in tests, no new dependencies, no real contact details or
  secrets. Hebrew only in `src/locales/he/signup.json`.
- Do not commit; the harness owns commits.
