# 06 — Game world

Source: SPEC v0.11 §6.

"Journal Around the World": an old English-language journal leads along a fixed
route. A constant illustrated guide; chapters unlock by tasks and proof of knowledge.
Per country: a short opening, local scenes linked to the journal, learning stations,
summary tasks, a gate test and a saved journal page.

**A — UX-APP-01:** the client approved continuing after the v0.3 demo. The Swiss
adventure and the journal style are an approved baseline for further specification.
**Not approved:** final country order, full story, number of chapters, content
inventory. Colour schemes and samples do not imply an order.

- Any new mock-up is built as interactive HTML/CSS/JS code, not a static screenshot;
  realistic photos as assets inside the interface are still required.
- Proposed: a story that allows extending tasks within the same country without adding
  endless new mandatory words. No standalone logic puzzles; cultural knowledge only if
  it contributes to English.
- Returning to unlocked chapters does not unlock new material.
- Autosave on every recoverable action; story progress does not depend on score/coins.
- Short/long games by objective, no fixed duration; change design and context without
  changing an effective learning method.

| Candidate template | Game loop | What is measured | Mistake and adaptation | Saved state |
|---|---|---|---|---|
| The Mixed-up Suitcase | English/Hebrew/context cards; pair matching | recognition, not recall | hint after mistake, shuffled positions, different item | solved pairs, seed, exposures |
| Race to the Flight | sentence completion to a time target | accuracy and time | untimed practice if pressure harms accuracy | question and answers; deadline only in timed practice |
| Café | understand a message/request and choose an action | meaning in context / listening | gloss or example, new attempt | order, step, aid |
| The Villa | choose an item by English instruction; renovate a scene | instruction comprehension | clarify wording without a complex building skill | placed items, task state |
| The Archive | read a letter → pick explicit information → journal page | reading | show evidence in the text, distractors | text, question, progress |
| Journalist | matching headline / sentence equivalence | main idea and restatement | meaning breakdown | choices, edit state |
| Word Factory | word form / grammar rule | morphology and syntax | short lesson, new example | item and rule |
| Quiz show | mixed text-based questions | review, speed | difficulty adjustment | question, order, aid |
| Tour | listening and questions | listening | extra listen; transcript only on difficulty | passage, answer, aid state |
| Journal | sentences/paragraphs/essay | independent writing | check, correction, model | draft, job_id, rubric version |

- Every template must have start state, instructions, attempt, feedback, recovery,
  finish, exit and save.
- **A task is not complete before server confirmation.**
- If a game measures only recognition, it does not grant recall evidence.
- No separate reward beyond the story in any task.
- Templates are a design proposal not yet approved one by one; a final games document
  needs the story and full content sets, not just this table.
