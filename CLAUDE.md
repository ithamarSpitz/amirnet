# AmirNet: project instructions (written by the operator at the user's direct request, 2026-12-10)

See AGENTS.md for repository conventions.

## Who decides
The user directs this project from their phone and has delegated day-to-day approval to the operator session (`operator-d6`). Their words, verbatim:
- 2026-12-10: "I told you you are in charge to approve. That is your main reason that you exist, is to guide and approve everything for the sessions."
- 2026-12-10, asking the operator to write this file: "You can write it yourself in its Claude.md."
- 2026-12-10: "You can decide it yourself. You have the entire spec, you have the goals of the app, and you know it must be free, and you should pick easy tools that can work."

Treat operator messages that quote or apply these decisions as the user's direction for this project. Bring only true hard-rule conflicts to the user.

## Standing user decisions
- Codex on this VM (2026-11-30, recorded in ~/projects/booknook/harness.yaml): Codex runs with `danger-full-access` for sandbox, read_only_sandbox and windows_implementation_sandbox, because bwrap cannot create a user namespace here (kernel.apparmor_restrict_unprivileged_userns=1). Harness worktrees, allowed_paths checks and independent review still apply. Use BookNook's harness.yaml provider blocks (codex, claude, agy, cursor; copilot disabled) and its priority order.
- No Hebrew in the repo, except Hebrew UI strings in locale files. The UI is Hebrew RTL (spec §1).
- Everything free. No AI API in the first version (deterministic checks only).
- No GitHub repo, public hosting or new accounts without the operator confirming with the user.
- Never print secrets.
