---
# Task identity and scheduling (required unless noted).
id: S?-T?
stage: 1
model_class: worker
# max_attempts: null uses execution.default_max_attempts
# timeout_minutes: null uses execution.default_timeout_minutes
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/example/**
# Logical context aliases from harness.yaml, or repo-relative paths. Briefs should
# name the architecture sections they rely on when describing their required context.
context: []
# Set to docker only when environment.docker_enabled is true in harness.yaml.
environment: null
verification:
  - python -c "pass"
---

# Goal

One concrete outcome for this task.

# Scope

Implement exactly what belongs to this task.

# Out of scope

Nearby work that must not be pulled into this task.

# Acceptance criteria

1. Observable behavior one.
2. Observable behavior two.
