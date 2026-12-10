# 07 — Screens and UI states

Source: SPEC v0.11 §7. Coverage of the approved prototype is in part 14.

The table states product UI requirements. Prototype v0.3 (Appendix C) is an approved
demonstration baseline, not a promise that actions are implemented. The overall
design and the amount of data on the home screen were approved: cheerful
country-specific colours; **a journal instead of a map**; an illustrated character.
Sample data, countries, the country-switch button and sample results are **not**
operating requirements.

| Screen | Content and actions | Mandatory states / prototype gap |
|---|---|---|
| Sign-in | email/password, forgot, open link, sign out | generic error, expired, offline, paused; demo only today |
| Setup and diagnosis | date, simulation day, reminder, diagnosis | partial/resume, not measured, confidence, delayed; single sample today |
| Home | fatigue, teacher explanation, next task, remaining time, navigation | loading, previous plan, test day, accumulated review, done; sample data today |
| Journal | unlocked chapters, active chapter, what is missing to pass | saving, locked with reason, future checks, missing content |
| Words | attempt, exposure, senses, read-aloud, examples | before/after gloss, unsuitable image, audio failure |
| Game | instructions, gameplay, exit, feedback | correction, timeout, resume, hint, completion |
| Mastery | new item, confidence, independent answer | unknown, failed, pending, recheck due |
| Grammar | short rule/expansion, practice | mistake, competing rule, mixed check |
| Reading | LTR text, questions, targeted gloss | no full translation, feedback per distractor |
| Restatement | choice, breakdown, independent rephrase | equivalence, material error, uncertainty |
| Listening | player, replay, question, conditional transcript | no audio, loading, transcript invalid as proof |
| Writing | editor, word counter, submit, correction | draft save, waiting, QA, fallback |
| Dictionary | search by language, senses, state, pronunciation | empty, not found, audio error, no new learning |
| Notebook | rules, state, explanations, reviews | empty, not yet learned, review required |
| Simulation | preparation, instructions, sections, navigation, clock | prototype actually has 3 questions and a local timer; full mechanism per §8 required |
| Report | measures, trends, feedback, forecast | no data, different profile, practice only, no fake score |
| Settings | date, day, time, notifications, account | permission approval, push failure, schedule change; reset not present in production without approval |
| Service suspended / fault | Hebrew instructions, admin link | unverified state, resume after restore, no data loss |
| Exam change | source, diff, impact, approval | pending, reject, content not ready, history |

**Accessibility (E):** target WCAG 2.2 AA — contrast, focus indication, keyboard,
labels, text zoom, no reliance on colour alone.

- Screen fit at widths **360px and 1280px** at least as test targets, not an exclusive
  device requirement; long reading and question details are not cut off.
- Desktop may use a two-column layout; on phone text and question with a clear way
  back. **No horizontal scroll of the whole page.**
- RTL/LTR switching in paragraphs and fields. Clear Hebrew loading/message states.
- Prototype v0.3 uses localStorage, local answer keys and a local clock — illustration
  only, not production architecture. Its 14 simulated states are shown in a "states
  lab", not as server-connected fault/recovery screens. The design baseline is
  approved; product tests and final assets are still open.
- Do not use the Web Speech API as binding recording without checking availability /
  privacy; **pre-generated Piper TTS** is the candidate.
