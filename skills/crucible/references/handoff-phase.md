# Handoff Phase — Implementation Brief

## Implementation Brief (Phase 6)

A `PLAN.md` group larger than 30 lines or 2 files goes to one implementation subagent. Its brief stands alone, and you write it to `.crucible/run-<N>/briefs/<id>.md` before the launch:

- **Task** — `Implement finding <id> from .crucible/run-<N>/SPEC.md § <id>`; there is no ticket to read
- **The change** — the SPEC section: file path, line range, Before code, After code
- **Tests** — the section's test cases, each with the defect it catches
- **Off-limits** — the other groups' files, and everything under `.crucible/`
- **Return** — files changed, tests added, commands run with their results; no commit
