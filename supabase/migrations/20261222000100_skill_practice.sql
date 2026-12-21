-- Plans accept a new task kind, `skill_practice` (DEC-37 item 04). The plan functions do
-- not list kinds, so only the check constraint changes.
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
  'skill_practice'
));
