---
name: crucible
description: "Targeted multi-domain codebase audit. Use when auditing a user flow end to end, investigating issues that span several domains (auth, data, API, UI), or running a structured find-then-fix cycle over a named area. Produces a validated findings set and a SPEC handoff for implementation. Not for reviewing a single file or diff — that's code-review — or for fixing a bug whose cause is already known."
disable-model-invocation: true
---

# Crucible

Parallel domain recon → adversarial kill → plan → verify → SPEC → implement → PR.

## File Ownership Rule

**Subagents NEVER write files.** They return results as text. You (the orchestrator) write every artifact. Files are the cross-phase handoff — subagent memory is not. Recon agents are read-only search agents (`Explore` in Claude Code) — no Edit or Write — but Bash can still write, so the rule is checked: snapshot `git status --porcelain -uall` once before the parallel launch and once after all return. Any difference → discard all recon output and rerun the domains one at a time, with the check around each.

## Paths and agents

**Paths.** `scripts/`, `assets/`, and `references/` are relative to this skill's directory — the folder holding this `SKILL.md`, wherever the skill is installed (plugin cache, `.claude/skills/crucible/`, or elsewhere). Resolve script paths against it. `.crucible/` paths are relative to the root of the audited repo.

**Agents.** Phase 2 uses a `refuter` and Phase 4 a `verifier`. Take the first that exists:

1. Plugin install → agent types `robcsaszar-crucible:refuter` and `robcsaszar-crucible:verifier`
2. Agent files copied into the project → `refuter` and `verifier` — check that each is the crucible agent: its body opens "You are a refuter." / "You are a verifier."
3. Neither (the skill was installed alone) → fallback: spawn a general-purpose agent — a read-only one where the harness offers it — whose prompt opens with the Fallback opener in [`references/adversarial-phase.md`](references/adversarial-phase.md), then the brief. The opener gives the absolute path of [`references/refuter-rules.md`](references/refuter-rules.md) or [`references/verifier-rules.md`](references/verifier-rules.md), and the agent Reads that file in full as its first step. Give the path, never a summary or paraphrase of the rules. A fallback agent can Edit and Write, so run the `git status --porcelain -uall` check around every fallback launch; any difference → undo only what that agent changed, discard its output, and rerun it once.

The verdict words, report shapes, and mappings below are the same on all three paths.

## Setup

Parse the invocation for:

- **Domains** (required) — user-facing areas to audit, e.g. `player`, `curator`
- **Scope hint** (optional) — narrow focus within a domain, e.g. `lobby SSE`, `role selection`

Determine output directory: `.crucible/run-<N>/` where N is the next unused integer.

**Prior-run check**: scan `.crucible/` for existing run directories. Read each `findings.json`. Feed `id — title — files[0].path` for each prior confirmed finding as a skip list into Phase 1 agents — IDs restart every run, so an ID alone names nothing — don't re-discover known fixed issues; weight effort toward gaps.

Files written this run (all by orchestrator):

| File | Phase | Role |
|------|-------|------|
| `codebase-map.md` | 1 | Context injected verbatim into all downstream agents |
| `recon-<domain>.json` | 1 | Per-domain raw findings |
| `findings.json` | 1→2→4 | Merged findings; verdicts appended each phase |
| `PLAN.md` | 3 | Prioritized fix plan |
| `SPEC.md` | 5 | Before/after code + test cases per finding |

## Phase 1 — Recon

MANDATORY READ [`references/recon-phase.md`](references/recon-phase.md) before launching agents.

Launch one read-only search agent per declared domain (`Explore` in Claude Code; a mid-tier model such as `sonnet` is enough), all in parallel. Feed each: codebase path, domain name, scope hint (if any), the prior-run skip list.

Agents return a JSON object, `{"checked": [...], "findings": [...]}`. Prose instead → re-prompt once with the exact shape from `references/recon-phase.md`. Fails again → write `recon-<domain>.json` as `[]` and record the domain as **FAILED** in `codebase-map.md`. Continue — one failed domain is recoverable; do not abort the run. A FAILED domain is unaudited, never clean.

Collect valid responses, then:

1. Write `recon-<domain>.json` per agent response — its `findings` array
2. Synthesize `codebase-map.md` — key file paths, domain boundaries, shared modules, conventions, each domain's `checked` list, and every FAILED domain
3. Merge all domain findings into `findings.json`, adding `verdict: "confirmed"` to each — the schema's discriminator
4. Merge duplicates by `references/recon-phase.md` § Duplicate findings — one defect two domains reported is one finding

Completion criterion: every domain has a `recon-<domain>.json`, `codebase-map.md` written, `findings.json` written. Do NOT load `references/adversarial-phase.md` until Phase 2.

## Phase 2 — Adversarial Review

MANDATORY READ [`references/adversarial-phase.md`](references/adversarial-phase.md) before launching agents.

Spawn one `refuter` per batch of at most six findings from one domain, all in parallel — a batch that size fits one run. Each gets that domain's findings as claims and `codebase-map.md` — NOT the recon agent's reasoning. Independence boundary is the quality gate.

The refuter returns SURVIVED / REJECTED / DOWNGRADED per finding. Write each into `findings.json`: SURVIVED → `adversarial_verdict: "confirmed"`; DOWNGRADED → `"downgraded"` and the new severity; REJECTED → replace the entry with `{verdict: "rejected", id, domain, title, reason}`, its evidence as `reason`. Its ATTACKED, STRONGEST OBJECTION, and COULD NOT EXAMINE lines go into `adversarial_notes`. You never override a verdict: with new evidence, send the finding back once; without it, the verdict stands and your disagreement is recorded (`references/adversarial-phase.md` § Disagreeing with a Verdict). A refuter that returns no report is spawned again with its batch split in two. Run `node scripts/validate-findings.cjs .crucible/run-<N>/findings.json` — fix any schema errors before Phase 3.

**When the validator itself can't run** — `node` not on PATH, the script or its schema missing, a usage error, or any failure before validation begins (`Failed to load schema`, `Failed to parse JSON`) — this is not a pass. Note `⚠ findings unvalidated — validator unavailable: <reason>` in the findings output and at the top of the SPEC handoff, then continue. A schema *rejection* is the opposite case and always blocks: fix the findings, re-run, do not proceed on a rejection. Both currently exit `1`, so read the error text, not the exit code.

Completion criterion: every finding has an `adversarial_verdict` field or is rejected. Schema validation passes. Do NOT reload `references/recon-phase.md` from this point forward.

## Phase 3 — Plan Synthesis

**Zero-findings check**: before synthesizing, count confirmed + downgraded entries in `findings.json`. If zero, write `.crucible/run-<N>/REPORT.md` with one line — "No actionable findings after adversarial review." when every domain ran, or "<n> of <m> domains FAILED recon (<names>) — not a clean result." when any did not. Stop — do not open a PR.

Synthesize confirmed + downgraded findings from `findings.json` into `PLAN.md`:

- **P1 (critical/high)**: broken core flows, data loss, permanent disconnection
- **P2 (medium)**: user-visible errors, missing recovery paths
- **P3 (low)**: polish, doc drift, copy issues

Group findings that share a root cause — one fix may eliminate several. When grouping: the highest severity among the grouped findings sets the group's priority. If grouped findings have conflicting fix approaches, split them — shared root cause does not require a shared fix. Declare fix order where dependencies exist. Rejected findings excluded entirely.

Completion criterion: `PLAN.md` written; every confirmed finding appears exactly once.

## Phase 4 — Independent Verification

Spawn one `verifier` with the Verification Brief in [`references/adversarial-phase.md`](references/adversarial-phase.md): one claim per confirmed finding, P3 included, at `files[0]`. A finding with a `quote` gets that quote as its only claim — the quote alone locates it. Only a finding without a `quote` gets a description claim naming the component `root_cause` cites. The brief carries a `Script: <absolute path>` line: `scripts/verify-claims.mjs`, resolved against this skill's directory. The verifier runs it once for the exact-text checks — it reads local files only and writes nothing — and reads the rest itself; when `node` or the script is missing it checks every claim by hand and its last line says `SCRIPT: not run`. Map its VERIFIED / CORRECTED / REJECTED / UNSURE verdicts as that file says.

The PATTERN check — does the pattern `fix_approach` describes still appear in the current code — is your own read per P1 + P2 finding: it is interpretation, which the verifier does not do.

Apply all corrections to `PLAN.md` and `findings.json`. Run schema validation again. `PLAN.md` and `findings.json` must agree — no disagreement between deliverables.

Completion criterion: every confirmed finding verified or corrected. All corrections applied. Schema passes.

## Phase 5 — SPEC

Write `SPEC.md` with one section per confirmed finding (P1 → P2 → P3 order):

- Exact file path + line range (verified)
- Before code (real source, not pseudocode)
- After code (concrete fix)
- Test cases: one sentence per behavior the test must verify, and the defect it catches — it fails on the Before code because <reason>

Run `node scripts/validate-findings.cjs .crucible/run-<N>/findings.json --pre-spec` as the final check.

Completion criterion: every PLAN.md entry has a SPEC section. Validation passes.

## Phase 6 — Handoff

1. `git switch -c fix/crucible-run-<N>` before the first commit; `.crucible/run-<N>/` goes into that first commit, so the PR's links to `PLAN.md` and `SPEC.md` resolve and the next run's prior-run check finds it
2. Update flow docs (`docs/flows/`) for any finding that changes a user-facing behaviour
3. Implement `SPEC.md`, one `PLAN.md` group of findings at a time, in fix order. A change of ≤30 lines across 1–2 files → implement it in-session. Anything larger → hand it to one implementation subagent (a `builder`-style agent when the project defines one, else a general-purpose agent) with a brief that stands alone, written to `.crucible/run-<N>/briefs/<id>.md`:
   - **Task** — `Implement finding <id> from .crucible/run-<N>/SPEC.md § <id>`; there is no ticket to read
   - **The change** — the SPEC section: file path, line range, Before code, After code
   - **Tests** — the section's test cases, each with the defect it catches
   - **Off-limits** — the other groups' files, and everything under `.crucible/`
   - **Return** — files changed, tests added, commands run with their results; no commit
4. Gate, then commit, each group before starting the next: read the diff and confirm it stays inside the group's files; confirm each new test fails without the fix and passes with it; run the project's own checks (tests for the touched files, typecheck, lint — whatever the repo defines) and fix what fails. One group at a time, never in parallel: groups share one working tree, so a second agent's half-applied edit would sit inside the first group's gate
5. Open a PR — this is the HITL gate; no intermediate approval is requested

PR body: link to `PLAN.md`, finding count by severity, link to `SPEC.md`, list of flow docs updated, and the run's counts — duplicates merged, findings the refuter rejected or downgraded, claims the verifier corrected, domains FAILED — and each refuter verdict you disagreed with.

## NEVER

- **NEVER ask a subagent to write a file**
  **Instead:** Have the agent return the content as text; write the file yourself.
  **Why:** Cross-phase state lives in files. If an agent writes directly, the orchestrator loses the canonical copy and cannot reconcile deliverables after Phase 4 corrections.

- **NEVER give an adversarial agent the recon agent's chain of reasoning**
  **Instead:** Pass only the structured finding (JSON) and `codebase-map.md`.
  **Why:** Seeing the recon agent's logic anchors the adversarial agent to the same assumptions — the independence boundary is what kills false positives.

- **NEVER proceed past Phase 2 with schema validation failures**
  **Instead:** Fix the failing fields in `findings.json` before synthesizing the plan.
  **Why:** A PLAN built on malformed findings produces a SPEC with wrong file paths and line numbers that the implementation step cannot use.

- **NEVER write `SPEC.md` while any confirmed finding has `verification: "pending"`**
  **Instead:** Run `node scripts/validate-findings.cjs .crucible/run-<N>/findings.json --pre-spec` and resolve all failures before Phase 5.
  **Why:** The `--pre-spec` guard exists in the validator script but is invisible unless invoked — an agent that skips this call will SPEC unverified file paths and silently pass wrong line numbers to implementation.
