---
id: S02-T6
stage: 2
model_class: worker
timeout_minutes: 35
review: true
allow_protected: false
depends_on:
  - S02-T1
allowed_paths:
  - package.json
  - package-lock.json
  - src/auth/client.ts
  - src/auth/auth.ts
  - src/auth/auth.test.ts
  - .env.example
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
environment: null
verification:
  - npm ci --no-audit --no-fund
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run build
  - npm run check:hebrew
---

# Goal

The app can build a Supabase client from two Vite environment variables (or run without
one), and sign-in, password-reset and sign-out return small result codes that never
reveal whether an account exists.

## Background

`docs/spec/03-learner-journey-and-planning.md` §3.1: accounts are created in advance (no
public sign-up); "forgot password" shows a generic message that does not reveal whether
an account exists. DEC-17 and DEC-19 in `docs/decisions.md`: Supabase Auth with
email/password; reset links come from Supabase's built-in email. No Supabase project
exists yet, so the app must build and run with no environment variables, and tests must
never touch the network. The next task (S02-T7) builds the sign-in screen on these
functions.

## Decisions (do not reopen)

1. Add the dependency `@supabase/supabase-js`, pinned to the exact latest 2.x version
   at install time, with `npm install` (lockfile updated). No other dependency or script
   changes.
2. `src/auth/client.ts` starts with `/// <reference types="vite/client" />` and exports
   `getSupabase(): SupabaseClient | null`. It reads `import.meta.env.VITE_SUPABASE_URL`
   and `import.meta.env.VITE_SUPABASE_ANON_KEY`; if either is missing or empty it
   returns `null`; otherwise it creates the client once (later calls return the same
   instance).
3. `src/auth/auth.ts` exports `type AuthError = { status?: number; name?: string;
   message: string }` and `type AuthPort = { signInWithPassword(c: { email: string;
   password: string }): Promise<{ error: AuthError | null }>; resetPasswordForEmail(email:
   string, options: { redirectTo: string }): Promise<{ error: AuthError | null }>;
   signOut(): Promise<{ error: AuthError | null }> }`, a structural subset of
   `supabase.auth`, so `getSupabase()!.auth` satisfies it.
4. `signIn(port, email, password): Promise<"ok" | "invalid" | "offline" | "error">`,
   `requestReset(port, email, redirectTo): Promise<"sent" | "offline" | "error">`,
   `signOut(port): Promise<"ok" | "offline" | "error">`. The email is trimmed and
   lower-cased; an empty email or password returns `"invalid"` (reset: `"sent"`) without
   calling the port.
5. Error mapping, shared by all three: the port throwing, an error named
   `AuthRetryableFetchError` or status `0` → `"offline"`; status 400–499 except 429 →
   `"invalid"` for sign-in and `"sent"` for reset; 429, 500+ or anything else →
   `"error"`.
6. `.env.example` lists `VITE_SUPABASE_URL=` and `VITE_SUPABASE_ANON_KEY=` with empty
   values and one English comment line. No real values anywhere.

## Acceptance criteria

1. `src/auth/auth.test.ts` uses a fake `AuthPort` (no network): valid credentials give
   `"ok"`; a 400 error gives `"invalid"`, the same for a known and an unknown email.
2. `requestReset` gives `"sent"` for success, 400 and 422, `"error"` for 429 and 500,
   and `"offline"` when the port throws a `TypeError`.
3. The email passed to the port is trimmed and lower-cased; empty inputs never reach
   the port.
4. With `vi.stubEnv` setting both variables to empty strings, `getSupabase()` returns
   `null`; with both set to dummy values it returns the same object on two calls and
   makes no network request during creation.
5. `package.json` pins `@supabase/supabase-js` to an exact version; `npm run build`
   succeeds with no environment variables set.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No secrets, project URLs or keys in any file. Tests make no network calls. No Hebrew
  characters. No AI or paid dependency.
- Do not commit; the harness owns commits.
