# Adversarial & Verification Phase — Agent Contracts

## Independence Boundary

The refuter receives its domain's finding JSON and `codebase-map.md`; the verifier receives claim lines drawn from the findings. Neither receives:

- The recon agent's prose reasoning
- Findings from other domains
- Any context about what the recon agent "intended"

Violating the independence boundary collapses the adversarial review into a rubber stamp.

---

## Fallback opener

On the fallback path a general-purpose agent stands in for the `refuter` or the `verifier`. It reads the rules itself, from the file the skill ships, so it works from the same text as the agent definition. The brief gives the file's path and nothing of its content: a summary or paraphrase drops the rules the agent most needs, and the agent cannot tell what is missing. Resolve the path against this skill's directory; `<file>` is `refuter-rules.md` or `verifier-rules.md`:

```text
Rules: <absolute path of references/<file>>
Your first step is to Read that file in full. It holds your standing rules, verdicts, and report shape; follow it exactly. Use read and search tools only — for a verifier, plus the one `node` call its rules name.
```

A report that is not in the shape the rules file sets → the agent did not work from it; discard the report and run the agent once more.

---

## Adversarial Brief (Phase 2 — `refuter`)

One `refuter` per batch of at most six findings from one domain. Its standing rules, verdicts, and report shape live in the agent definition (`agents/refuter.md` in the crucible repo), mirrored in [`refuter-rules.md`](refuter-rules.md); the brief carries only the claims and the map. On the fallback path (see SKILL.md § Paths and agents) the prompt is the Fallback opener for `refuter-rules.md`, then this brief. Replace `[CODEBASE_MAP]` and `[FINDINGS_JSON]`.

```text
Repo: <path>. Disprove each finding below. Each is one claim; attack it alone.

Codebase context:
---
[CODEBASE_MAP]
---

Findings (claims), one JSON object each, id first:
[FINDINGS_JSON]
```

## Verdict Mapping

| Refuter verdict | `findings.json` |
|---------|--------|
| SURVIVED | `adversarial_verdict: "confirmed"` |
| DOWNGRADED to `<severity>` | `adversarial_verdict: "downgraded"`, `severity` updated |
| no report, after the batch was split and rerun | `adversarial_verdict: "unrefuted"`, the reason in `adversarial_notes`; `--pre-spec` accepts it, and `PLAN.md`, `SPEC.md`, and the PR body flag it `⚠ unrefuted` |
| REJECTED | entry replaced by `{verdict: "rejected", id, domain, title, reason}`, `reason` = its evidence |

`adversarial_notes` takes the refuter's ATTACKED, STRONGEST OBJECTION, and COULD NOT EXAMINE lines — a SURVIVED finding is stored as `confirmed`, so the objection it survived must travel with it. After all verdicts are written, run the schema validator. Rejected findings must still appear in findings.json (with `verdict: "rejected"`) — the record of what was disproved is part of the audit trail.

## When the Validator Cannot Run

`node` not on PATH, the script or its schema missing, a usage error, or any failure before validation begins (`Failed to load schema`, `Failed to parse JSON`) — this is not a pass. Note `⚠ findings unvalidated — validator unavailable: <reason>` in the findings output and at the top of the SPEC handoff, then continue. A schema *rejection* is the opposite case and always blocks: fix the findings, re-run, do not proceed on a rejection. Both exit `1`, so read the error text, not the exit code.

## Disagreeing with a Verdict

The verdict is the refuter's, and you do not override it in either direction: you do not keep a finding it REJECTED, drop one that SURVIVED, or change the severity of a DOWNGRADED one.

- **You hold new evidence** — a `path:line`, a commit, or command output that the refuter's ATTACKED and COULD NOT EXAMINE lines show it did not see → send that finding back once, to a fresh refuter, with the same brief plus one line, `Evidence: <path:line | commit | command → output>`. The evidence, not your argument for it. Its verdict replaces the first and is final; the finding does not go back a second time.
- **You hold no new evidence** → the verdict stands.

When you still disagree with the verdict that stands, record it: append `ORCHESTRATOR DISAGREES: <why, with the evidence>` to `adversarial_notes`, or to `reason` on a rejected entry, and list the finding in the PR body — or in `REPORT.md` when the run stops at zero findings.

---

## Verification Brief (Phase 4 — `verifier`)

One `verifier` over every confirmed finding's literal claims; its rules and report shape live in the agent definition (`agents/verifier.md` in the crucible repo), mirrored in [`verifier-rules.md`](verifier-rules.md). On the fallback path the prompt is the Fallback opener for `verifier-rules.md`, then this brief. Exactly one claim line per finding — the `.1` shape when it has a `quote`, the `.2` shape when it has none, never both:

```text
Repo: <absolute path of the audited repo>
Script: <absolute path of scripts/verify-claims.mjs, resolved against this skill's directory>

Verify these claims:

<id>.1 <files[0].path>:<files[0].lines[0]> — `<quote>`
<id>.2 <files[0].path>:<files[0].lines[0]> — the <component named in root_cause>
```

A finding with a `quote` gets claim `.1` and nothing else: the quote is the defect's own line, and the quote alone locates it. A component claim beside it would point at the line where the component is declared, and a CORRECTED on that claim would move the finding off its defect line. Only a finding without a `quote` gets claim `.2`.

The verifier passes the `Repo:` path to the script as `--root`, so the claims' relative paths resolve against the audited repo wherever the verifier runs.

Map each verdict back to its finding: VERIFIED → `verification: "verified"`; CORRECTED → shift `files[0].lines` so it starts at the new line, keep the `quote`, `"corrected"`; REJECTED → entry replaced by `{verdict: "rejected", id, domain, title, reason}`; UNSURE → read the candidates yourself and settle it as one of the three.

The PATTERN check — does the pattern `fix_approach` describes still appear in the current code — is the orchestrator's own read, not the verifier's: deciding whether code matches a described pattern is interpretation.

## Reconciliation Rule

After applying all Phase 4 corrections:

- `PLAN.md` and `findings.json` must agree on every file path, line number, and severity
- If a finding was CORRECTED, update both files
- If a finding was REJECTED in Phase 4, remove it from PLAN.md and change its verdict in findings.json
- Run schema validation one final time before writing SPEC.md

A human-readable PLAN that disagrees with the machine-readable findings.json is a defect in the skill output.
