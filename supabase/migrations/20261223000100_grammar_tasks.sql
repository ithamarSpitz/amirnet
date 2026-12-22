-- Plans accept two new task kinds, `grammar_lesson` and `grammar_check` (DEC-36). The plan
-- functions do not list kinds, so only the check constraint changes. Every existing kind stays.
alter table public.plan_tasks drop constraint plan_tasks_kind_check;
alter table public.plan_tasks add constraint plan_tasks_kind_check check (kind in (
  'prior_learner_action',
  'due_review',
  'matured_assigned_check',
  'assigned_replacement',
  'unassigned_new_skill',
  'unassigned_new_sense',
  'simulation_obligation',
  'same_day_recall',
  'day_assessment',
  'spelling_practice',
  'spelling_transfer',
  'game',
  'skill_practice',
  'grammar_lesson',
  'grammar_check'
));
