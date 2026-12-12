# Changelog

All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning follows [SemVer](https://semver.org/).

## [0.7.0] - 2026-12-12

### Added

- Two agents ship with the repo: `agents/refuter.md` and `agents/verifier.md`. A marketplace install registers them as `robcsaszar-crucible:refuter` and `robcsaszar-crucible:verifier`. Their rules are mirrored in `references/refuter-rules.md` and `references/verifier-rules.md`, so a skill installed without the agents (`npx skills add`) spawns a general-purpose agent whose first step is to Read the rules file; the brief gives its absolute path and never a paraphrase of the rules.
- `scripts/verify-claims.mjs`: a claim checker the `verifier` runs once over all its claims. It matches quoted text exactly and returns VERIFIED, CORRECTED (the text is on one other line), REJECTED (the text or the path is absent), or UNSURE (the text is on several lines) per claim. It needs Node 18 or later, has no dependencies, makes no network calls, reads no key, and writes no file. A claim that only describes a line, or that mixes quoted spans with prose, comes back UNSURE with the line's text, and the verifier settles it by reading. A quote may itself hold backticks. When `node` is missing or the script cannot run, the verifier checks every claim by hand.
- The `verifier` runs on `sonnet`. The script takes the exact-text checks, so what is left to the model is the reading: whether a described construct is written on a line or only mentioned there. That is a judgment, and a wrong one moves a fix to the wrong line.
- Findings carry an optional `quote` field: the code on the first cited line, copied verbatim. Phase 4 checks it as literal text.
- Recon agents return `{"checked": [...], "findings": [...]}`. `checked` lists every audit angle run and the files it covered, so an empty result can be told apart from an audit that never ran.
- A domain whose recon agent fails twice is recorded as **FAILED** in `codebase-map.md`. The zero-findings report names FAILED domains instead of reading as a clean result, and the PR body counts them.
- Duplicate findings are merged before Phase 2. Two findings are candidates when they cite the same path and line or carry the same `quote`, and duplicates when one fix closes both. The highest severity is kept, then the one with a `quote`, then the first listed; it takes the others' `files` and `test_cases`, and each other one is recorded as `rejected` with `reason: "duplicate of <id> — <path>:<line>"`. The PR body counts duplicates merged.
- The orchestrator does not override a refuter verdict. With new evidence — a `path:line`, a commit, or command output the refuter did not see — it sends the finding back once to a fresh refuter, and that verdict is final. Without new evidence the verdict stands. A disagreement that remains is appended to `adversarial_notes` (or `reason`) as `ORCHESTRATOR DISAGREES:` and listed in the PR body or `REPORT.md`.
- The no-write check saves its `git status --porcelain -uall` snapshot to `.crucible/run-<N>/git-status-before.txt` and compares the next snapshot against it, ignoring files the orchestrator wrote itself.
- The Verification Brief opens with `Repo:` and `Script:` lines, both absolute paths, and the verifier passes the `Repo:` path to `verify-claims.mjs` as `--root`.
- The Phase 6 implementation brief lives in `references/handoff-phase.md`, and the validator-cannot-run rule in `references/adversarial-phase.md`.
- SKILL.md states how script paths resolve: relative to the skill's own directory, wherever it is installed.

### Changed

- `validate-findings.cjs --pre-spec` now fails on every confirmed finding with `verification` missing or `"pending"`, at any severity. It checked only `critical` and `high` before. A `findings.json` with unverified medium or low findings that passed 0.6.x now fails.
- `validate-findings.cjs --pre-spec` fails on a confirmed finding with no `adversarial_verdict`. `adversarial_verdict` takes a third value, `"unrefuted"`, for a finding whose refuter returned no report even after its batch was split; it passes `--pre-spec` and is flagged `⚠ unrefuted` in `PLAN.md`, `SPEC.md`, and the PR body.
- Phase 2 uses a `refuter` per batch of at most six findings from one domain, in place of one general agent per finding. Verdicts are SURVIVED / REJECTED / DOWNGRADED; what the refuter attacked, its strongest remaining objection, and what it could not examine are kept in `adversarial_notes`.
- Phase 4 uses one `verifier` over one claim per confirmed finding, P3 included, in place of one research agent per P1/P2 finding. A finding with a `quote` is checked by its quote alone, which keeps it on its defect line; a component claim would point at the line that declares the component. Only a finding without a `quote` gets a claim naming the component `root_cause` cites. The check that `fix_approach` still matches current code stays with the orchestrator.
- Recon agents are read-only search agents (`Explore` in Claude Code). The no-write rule is checked by comparing `git status --porcelain -uall` before and after the launch.
- The prior-run skip list carries `id — title — files[0].path` per finding. IDs restart every run, so an ID alone identified nothing.
- Phase 6 no longer invokes an `implement` skill. It creates a `fix/crucible-run-<N>` branch, commits the run folder first, implements one group of findings at a time — in-session or through one briefed subagent — and gates and commits each group before the next. The PR body adds counts of refuter rejections and downgrades, verifier corrections, and FAILED domains.
- SPEC test cases name the defect each one catches: why the test fails on the Before code.
- The recon prompt's layer paths are marked as an example to replace with the audited codebase's directories, and its reconnection angle asks what the user sees when the connection closes for good.

## [0.6.1] - 2026-09-22

### Fixed

- `references/recon-phase.md`: the recon prompt pointed at `src/components/` for UI components. Corrected to `src/lib/components/`, matching the SvelteKit convention the rest of the prompt already assumes.

## [0.6.0] - 2026-08-14

### Changed

- Added a failure branch for `validate-findings.cjs`. A schema rejection still blocks; a validator that cannot run (missing `node`, missing script or schema, usage error) now marks the findings `⚠ unvalidated` in both the findings output and the SPEC handoff instead of silently reading as validated. Both cases exit `1`, so the branch keys on the error text.
- Description rewritten as trigger conditions rather than a phase summary, and given a negative trigger (single-file review, bugs with a known cause). Trigger phrasing removed — the skill sets `disable-model-invocation: true`, so its description is human-facing only.

## [0.5.0] - 2026-07-10

### Added

- Initial release: crucible skill.

[0.7.0]: https://github.com/robcsaszar/crucible/releases/tag/v0.7.0
[0.6.1]: https://github.com/robcsaszar/crucible/releases/tag/v0.6.1
[0.6.0]: https://github.com/robcsaszar/crucible/releases/tag/v0.6.0
[0.5.0]: https://github.com/robcsaszar/crucible/releases/tag/v0.5.0
