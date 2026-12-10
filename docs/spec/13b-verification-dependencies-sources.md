# 13b — Verification protocol additions, dependencies, open items, sources

Source: SPEC v0.11 §13.6, §13.7, §13.8.

## §13.6 Verification protocol additions and the delivery decision

| Id | Mandatory acceptance evidence (NOT RUN) |
|---|---|
| V08-T01 / REQ.N01,N09 | Every source entry has mapping/exclusion, version and licence; a fixture with a missing source row or two conflicting meanings blocks release |
| V08-T02 / REQ.N12,N18 | All route countries and mandatory content in a verified manifest; removing a mandatory sense/scene/audio file/rubric in the last country causes BLOCK before use starts |
| V08-T03 / REQ.M03,N13 | Two questions from the same family, even worded differently, do not create two evidences; inventory verified separately per evidence type and sense |
| V08-T04 / REQ.N12,N18 | Batch log of a full country with writing/editing/rejection times; conservative pace scenarios recomputed; no PASS on an unmeasured hour estimate |
| V08-T05 / REQ.E06,E07,N18 | Test all possible simulation branches including two experimental sections of the same type, a targeted shortage in hard section 5, and phone exposure; a shortage is found before start |
| V08-T06 / REQ.T01,T10 | Changing product availability date, morning exam, absence days and the 96h window; time is recomputed and impossible future verifications are not shown |
| V08-T07 / REQ.W07,N14 | A checker failed QA at essay level but passed at translation level; no essay gate pass; verified fallback only or explicit waiting |
| V08-T08 / REQ.N12,N18 | Reserve exhausted after failures/dropouts; no recycling an exposed item as fresh, no uncontrolled use-time generation, a blocker is shown |
| V08-T09 / REQ.V01–V08 | Separate QA for decline senses A/B, noun/verb, an ambiguous distractor and an alternative translation; no record approval based on a two-sense sample |
| V08-T10 / REQ.P04,N03,N14 | AI trial budget computed per stratum and real duration, including retries; no mixing trial with learner use before route approval |

- These ids are not ten new client requirements: they are extra acceptance tests for
  professional proposals and existing requirements. The original 112 requirements are
  kept in Appendix B (background part 02); AUD and DEC findings in Appendix A.
- A full mapping to every positive/negative test and actual evidence is still needed.
  QA gates are not PASS.
- The developer must prove capacity by measurement; there is no need to build the
  product to find a content-preparation blocker.
- Free account availability, AI, email verification, physical push, deletion,
  encryption and backup must also be verified.
- The human-rater definition is an option the client approved in principle, not an
  available person or approval to hand over particular answers. Free human checking
  cannot be proven by a tool existing. **Without a QA-passed checker there is no
  release approval, even if every closed exercise is excellent.**

## §13.7 Dependencies, open items and next plan

| Stage | Work |
|---|---|
| A | Candidate window for learning start and exam, legal source, and preparation person-hour budget; define a measurable lexical route and scope, without assuming all 3,766 entries are needed |
| B | Professional country dossier, QA and work pace; separate holdout for AI evaluation, costs and queue |
| C | Full-route estimate including skills, story, reserve and tests; if the window is not possible, report to the client |
| D | Prove cloud infrastructure and verify security/drafts/backups per the acceptance conditions |
| E | UX prototype v0.3 baseline approved (UX-APP-01); product screens, full story, assets and accessibility tests not done |
| F | Second independent review completed; spec handling in 0.10. Priority now is measurable feasibility trials per §9.1, not more review instead of evidence |

> **Amended by DEC-29 (user decision 2026-12-10, `docs/decisions.md`).** Stage A's person-hour budget and stage B's
> human QA pace are replaced by harness batches with independent review (DEC-29).

Only after gates close: handover for full implementation. Isolated feasibility trials
by qualified roles may run before product development, not on personal data and not
paid. Planning is not a substitute for a trial.

**Open:** full story and route (UX-FINAL), actual exam date, institution if needed
(INSTITUTION), preparation/QA throughput, rater availability, vault provider, backup
and feasibility measurement. START-WINDOW, DRAFT-REOPEN and ACCOUNT-OWNER are closed as
client decisions; implementation and tests remain open. Do not re-ask closed decisions
or push a professional choice such as word count onto the client. Document 0.11 is for
research and feasibility proof, not full development. No full pool was created, no human
pilot run, no cloud infrastructure tested. Full requirement/test mapping still missing.

## §13.8 Sources checked in round 0.8

Check date 7 Dec 2026. Evidence mostly from source pages or abstracts, not a new
systematic review of full papers; ILTA came back in a search result, opening the full
page failed. No full-PDF check is claimed.

- V08-S1: NGSL 1.2 authors' page (entries/supplement/frequency): https://www.newgeneralservicelist.com/new-general-service-list
- V08-S2: NAWL 1.2 authors' page (combined coverage, counting units): https://www.newgeneralservicelist.com/new-academic-word-list
- V08-S3: Nation (2006), How Large a Vocabulary is Needed For Reading and Listening? https://doi.org/10.3138/cmlr.63.1.59 (abstract: https://doi.org/djfssx)
- V08-S4: Webb, Yanagisawa & Uchihara (2020), How Effective Are Intentional Vocabulary-Learning Activities? https://doi.org/10.1111/modl.12671
- V08-S5: Kim & Webb, spaced practice meta-analysis: https://doi.org/10.1111/lang.12479
- V08-S6: Review of laboratory studies of adult L2 vocabulary training: https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/abs/review-of-laboratory-studies-of-adult-second-language-vocabulary-training/18F0A5D1FFC829CE05931B2EEE83124A
- V08-S7: ALTE guides, incl. 2026 assessment guide edition: https://www.alte.org/Materials
- V08-S8: Council of Europe, developing tests and examining: https://www.coe.int/en/web/common-european-framework-reference-languages/developing-tests-examining
- V08-S9: ILTA Guidelines for Practice (search result only): https://www.iltaonline.com/page/ILTAGuidelinesforPractice2024
- V08-S10: NITE, AmirNet guidance: https://www.nite.org.il/other-tests/amirnet/tips/
- V08-S11: NITE, terms of use: https://www.nite.org.il/using-practice-tests/
