---
id: S02-T7
stage: 3
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S02-T6
allowed_paths:
  - src/screens/SignIn.tsx
  - src/screens/SignIn.test.tsx
  - src/locales/he/auth.json
  - src/i18n/index.ts
  - src/App.tsx
  - src/main.tsx
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run build
  - npm run check:hebrew
---

# Goal

A Hebrew right-to-left sign-in screen with a "forgot password" form lets the learner sign
in, request a reset link and sign out, showing only generic messages, and the app shows
it whenever Supabase is configured and no session exists.

## Background

`docs/spec/07-screens-and-ui-states.md` §7 (Sign-in row): email/password, forgot
password, sign out; states: generic error, offline. `docs/spec/03-learner-journey-and-planning.md`
§3.1: no public sign-up; the reset message must not reveal whether an account exists.
DEC-03 in `docs/decisions.md`: UI text is Hebrew, right to left, and Hebrew lives only in
`src/locales/he/**` (enforced by `npm run check:hebrew`); English and email/password
fields are left to right. S02-T6 added the auth module (`src/auth/auth.ts`: `AuthPort`,
`signIn`, `requestReset`, `signOut` with result codes) and `getSupabase()` in
`src/auth/client.ts`, both read only here. Today `App` renders the RTL shell with
`t()` from `src/i18n/index.ts`, which reads `src/locales/he/common.json`; the existing
`src/App.test.tsx` must keep passing unchanged.

## Decisions (do not reopen)

1. `src/locales/he/auth.json` holds flat keys starting with `auth.`: labels for email and
   password, sign-in button, forgot-password link, reset form title and button, back to
   sign-in, sign-out button, and messages `auth.error.invalid`, `auth.error.offline`,
   `auth.error.generic`, `auth.reset.sent` (generic: "if this address has an account, a
   link was sent"). Natural Hebrew wording.
2. `src/i18n/index.ts` merges `common.json` and `auth.json` into one message table;
   `t()` keeps its behavior, including `[[key]]` for a missing key.
3. `src/screens/SignIn.tsx` exports `SignIn({ port, redirectTo, onSignedIn }: { port:
   AuthPort; redirectTo: string; onSignedIn(): void })` with two modes, sign-in and
   reset. Every visible string comes from `t()`. Inputs have associated labels; email
   input `type="email"`, `autoComplete="username"`, `dir="ltr"`; password input
   `type="password"`, `autoComplete="current-password"`, `dir="ltr"`. The submit button
   is disabled while a request is pending. Result `invalid` / `offline` / `error` shows
   the matching message; reset result `sent` shows `auth.reset.sent`.
4. `App` gains an optional prop `auth?: { port: AuthPort; initialSignedIn: boolean;
   redirectTo: string }`. Without it, `App` renders exactly as today. With it and not
   signed in, `App` renders `SignIn` inside the RTL `main`; signed in, it renders the
   existing shell plus a sign-out button that calls `signOut` and returns to `SignIn`.
5. `src/main.tsx`: if `getSupabase()` returns a client, read the current session with
   `client.auth.getSession()` and render `App` with `auth = { port: client.auth,
   initialSignedIn: session !== null, redirectTo: window.location.origin +
   import.meta.env.BASE_URL }`; otherwise render `App` with no props.

## Acceptance criteria

1. `src/screens/SignIn.test.tsx` (jsdom, fake `AuthPort`): a 400 sign-in error shows
   `t("auth.error.invalid")`, and the text is identical for a known and an unknown
   email.
2. The reset form shows `t("auth.reset.sent")` for both a known and an unknown email,
   and `t("auth.error.offline")` when the port throws a `TypeError`.
3. Rendering `App` with `auth` and `initialSignedIn: false` shows the sign-in form; a
   successful sign-in shows the shell heading; sign-out shows the form again.
4. The form sits inside `main[dir="rtl"][lang="he"]`, the email and password inputs
   have `dir="ltr"`, and no `.tsx` file contains Hebrew characters.
5. `src/App.test.tsx` passes unchanged; `npm run build` succeeds with no environment
   variables.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Hebrew only in `src/locales/he/auth.json`. No sign-up link or form. Tests make no
  network calls. No new dependencies.
- Do not commit; the harness owns commits.
