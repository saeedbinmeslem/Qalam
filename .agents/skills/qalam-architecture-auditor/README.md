# Qalam Architecture Auditor

This package contains the `qalam-architecture-auditor` Agent Skill.

## Contents
- `SKILL.md` — skill instructions and read-only audit procedure.

## Use
Ask Antigravity to inspect its supported Agent Skills discovery locations and install/copy this skill into the appropriate project-level or user-level skills directory. Then ask it to run the skill against the Qalam repository.

The skill is deliberately read-only except for creating the audit report under `docs/architecture/`. It must not modify application source code, dependencies, database records, or environment settings.
