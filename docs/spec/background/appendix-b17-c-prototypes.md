# Background — Prototype v0.2 (Part 17) and approved prototype v0.3 (Appendix C)

Source: SPEC v0.11 Part 17 (`prototype.html`, v0.2, historical) and Appendix C
(`amirnet_prototype_v3.html`, v0.3, **the approved design baseline per UX-APP-01**).
SHA-256 of v0.3: `437190b5f371b2087c34496a8a1e1fc644e828c5b0c16399fc41547f39b3c892`.

The full HTML is **not copied** into this repository: its UI strings are Hebrew, and
the project rule keeps Hebrew only in locale/resource files. The exact source stays in
the external spec file (Appendix C code block). This file records what an implementer
needs to reproduce the approved look without copying Hebrew.

## What v0.3 is

- A single self-contained HTML file (inline CSS and JS, no dependencies), `lang="he"
  dir="rtl"`, a yellow demo banner stating it is a code prototype with simulated data,
  no account, AI, reminders or server.
- Layout: a right-side (RTL) sidebar with brand mark, title and tagline ("your way to
  exemption"), a vertical nav, and a footer note; a main column with a top bar (country
  theme picker, mobile jump menu); a small bottom nav on narrow screens; a toast.
- Breakpoints at 800px and 520px. Font stack `Arial, 'Noto Sans Hebrew', sans-serif`,
  16px base, line-height 1.55. Visible 3px focus outline (`#ba8b46`). Rounded cards (18px),
  hero banner with a gradient and illustrated mountain art, an inline SVG illustrated
  guide avatar.
- State in `localStorage` keys `journal-demo-v3` and `journal-demo-exam-v3` (demo only;
  forbidden for production drafts per active §10).

## Screen ids (18) and their labels (translated)

| id | Label | id | Label |
|---|---|---|---|
| home | My day | listening | Listening comprehension |
| journey | Journey and journal | writing | Writing |
| country | Sample adventure | dictionary | My dictionary |
| scenarios | System states | notebook | Grammar notebook |
| word | Word learning | exam | Simulation |
| game | Memory game | report | Report |
| mastery | Mastery check | settings | Settings |
| grammar | Grammar | onboarding | Setup / diagnosis |
| reading | Reading comprehension | restatement | Restatement |

Demo settings defaults (demo only, **not** product defaults; active §3.1 forbids silent
defaults): simulation day Friday, reminder 19:00, reminder on, theme `swiss`.

## Country themes (CSS tokens, copied verbatim)

Countries in the demo: Switzerland (default), England, Italy, Japan — samples only, not
an approved order. Tokens:

```css
/* v0.3: themed travel journal, shared by all screens */
:root{--ink:#213c4b;--muted:#586976;--green:#176c83;--green2:#dff5f7;--bg:#f5fbff;--white:#fffefa;--line:#dce8ee;--gold:#ef9b3c;--shadow:0 8px 24px #17455b0c;--side:#164f68;--sideactive:#247c95;--sidelight:#e4f5ff;--sidehover:#246580;--hero1:#176b85;--hero2:#289eb1;--sun:#ffce66;--accent:#f9aa52;--paper:#fff8e7;--soft:#e8f7fb;--mountain:#9ad4dc;--mountain2:#4fa4b6}
:root[data-country="england"]{--ink:#30394d;--muted:#626779;--green:#584c9d;--green2:#eeeaff;--bg:#f8f7ff;--line:#e5e0f1;--gold:#db9c33;--side:#423b79;--sideactive:#6756ac;--sidehover:#574a91;--hero1:#584c9d;--hero2:#8c75ce;--sun:#ffd778;--accent:#f5a1b2;--paper:#fff9e9;--soft:#f0ecff;--mountain:#c5b8ed;--mountain2:#9a89d5}
:root[data-country="italy"]{--ink:#38483a;--muted:#647363;--green:#397441;--green2:#e6f5dd;--bg:#f9fcf2;--line:#e0e9d8;--gold:#e39b39;--side:#315b3d;--sideactive:#4a8450;--sidehover:#427249;--hero1:#397441;--hero2:#76a65c;--sun:#ffe18a;--accent:#f3a07b;--paper:#fff7df;--soft:#eef7e4;--mountain:#c1dda3;--mountain2:#8ab779}
:root[data-country="japan"]{--ink:#493444;--muted:#775d71;--green:#a13f71;--green2:#fbe6ef;--bg:#fff7fa;--line:#f0dce7;--gold:#e99a42;--side:#793759;--sideactive:#a94b7c;--sidehover:#914369;--hero1:#a13f71;--hero2:#db80a3;--sun:#ffdc84;--accent:#f5adb9;--paper:#fff7ea;--soft:#fbe9f1;--mountain:#eab6cf;--mountain2:#cf87b1}
```

## Known gaps (from active §14.4)

`complete()` shows a saved message without checking `save()`; `storeMission()` and
`essayInput()` show no save failure; reset deletes `journal-demo-v3` but not
`journal-demo-exam-v3`; plaintext draft in localStorage; free navigation, local clock and
local answer keys are demo only. Reviewer-reported FAILs: false save, double audio end,
focus returning to BODY, `lang` on the writing field, reset.

## v0.2 (Part 17)

Historical predecessor with the same shell and themes, 16 screens (no `country`,
`scenarios`), storage key `journal-demo-v1`, `save()` without a return value. Not a
design source.
