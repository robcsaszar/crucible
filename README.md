<p align="center"><img src=".github/crucible.png" width="400" alt="crucible banner"/></p>

# crucible

Audit skill: recon, then adversarial check, then verified findings only. No false positives survive.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) [![skills.sh](https://skills.sh/b/robcsaszar/crucible)](https://skills.sh/robcsaszar/crucible)

A targeted codebase audit skill: parallel domain recon agents, adversarial false-positive elimination, machine-validated findings JSON, and a SPEC handoff for implementation.

These skills follow the [Agent Skills specification](https://agentskills.io/specification) so they can be used by any skills-compatible agent.

## Installation

### npx skills

```
npx skills add robcsaszar/crucible
```

### Marketplace

```
/plugin marketplace add robcsaszar/crucible
/plugin install robcsaszar-crucible@crucible
```

### Manually

Copy the `skills/` directory into your project's `.claude/skills/`, and the two files in `agents/` into `.claude/agents/`.

### What each route installs

| Route | Skill | `refuter` and `verifier` agents |
|-------|-------|------|
| Marketplace | yes | yes, as `robcsaszar-crucible:refuter` and `robcsaszar-crucible:verifier` |
| Manually | yes | yes, if you copy `agents/` |
| `npx skills` | yes | no |

The skill works without the agents: it then spawns a general-purpose agent that reads the same rules, which ship inside the skill (`references/refuter-rules.md`, `references/verifier-rules.md`), as its first step. With the agents installed, each runs on the model and tool list its definition pins.

## Skill

`crucible` runs a structured, multi-phase audit of a codebase: parallel recon agents investigate the domains you name, a `refuter` tries to disprove each finding and returns it as survived, downgraded, or rejected, a prioritized plan is synthesized, a `verifier` checks the cited path, line, and quoted code of every remaining finding against current source, and the result is written out as a `SPEC.md` that the skill then implements on a branch and opens as a pull request. A domain whose recon fails is recorded as failed and never reported as clean. Use it when auditing a user flow, investigating cross-domain issues, or running a structured fix cycle.

## Agents

- `refuter` — tries to break one claim at a time from primary source. A claim it cannot break is `SURVIVED`, with the strongest remaining objection attached.
- `verifier` — checks literal claims only: the path exists and the cited line holds the stated text or construct. It never interprets. Quoted text is matched by a small local script (`scripts/verify-claims.mjs`: Node 18+, no dependencies, no network); a claim that only describes a line is read by the agent itself, as is every claim when `node` is not installed.

Both are read-only and useful outside an audit, wherever a claim or a cited location needs an independent check before someone acts on it.

## Safety

`crucible` ships two small scripts — a findings validator and a claim checker — and two agent definitions. Read [SAFETY.md](SAFETY.md) for what they do.

The rest of my skills and agents are listed at [nhg.design/skills](https://nhg.design/skills).

## License

[MIT](LICENSE) © Rob Csaszar
