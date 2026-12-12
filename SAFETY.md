# Safety notes

`crucible` ships two small scripts under `skills/crucible/scripts/`: `validate-findings.cjs` and `verify-claims.mjs`. This document describes what each does, and what the two agent definitions under `agents/` are allowed to do.

## `scripts/validate-findings.cjs`

Reads a findings JSON file (the path is passed as a command-line argument) and validates every entry against the schema at `assets/findings-schema.json`, which it also reads at runtime. The schema is the single source of truth: the script interprets a small JSON Schema subset (`type`, `properties`, `required`, `additionalProperties: false`, `enum`, `const`, `items`, `minItems`, `oneOf`) with a hand-rolled interpreter, no external validation library.

On top of the structural check, it applies two semantic rules that aren't expressible in the schema subset. When run with `--pre-spec`, every finding with `verdict: "confirmed"`, at any severity, must have a `verification` value other than `"pending"` — a missing `verification` field fails the same way — and must have an `adversarial_verdict`. `"unrefuted"` is a valid `adversarial_verdict`: it marks a finding no refuter returned a report on, so the gap is recorded rather than passed as refuted. These checks only run when the `--pre-spec` flag is passed; without it, only structural validation runs.

For each finding, errors are printed to stderr with the finding's index, id, and title. The script exits `0` when every finding passes and `1` if any error was found.

## What `validate-findings.cjs` doesn't do

Zero dependencies: only Node's built-in `fs` and `path` modules. It only reads the findings file and the schema file, both from paths given to it, either as an argument or resolved relative to its own directory (`assets/findings-schema.json`, one level up from `scripts/`). It never writes, deletes, or modifies any file, and it makes no network calls. Its side effects are limited to console output and its process exit code.

## `scripts/verify-claims.mjs`

Run by the `verifier` in Phase 4, once, over every claim. It reads claim lines from stdin — `<id> <path>:<line> — <text>`, with quoted text in backticks — and prints one verdict line per claim to stdout.

For a claim that quotes text, it reads the cited file and compares text exactly, runs of whitespace aside: on the cited line → `VERIFIED`; on exactly one other line → `CORRECTED` with that line number; on several lines → `UNSURE` with the line numbers; on no line → `REJECTED`. A path that does not exist is `REJECTED`. For a claim that only describes a line, it confirms the path and prints the cited line as `UNSURE`: it never judges meaning, and the agent settles those by reading.

It exits `0` when it ran, whatever the verdicts, and `2` on a usage error or input with no claim line. When `node` is missing or the script cannot run, the verifier checks every claim by hand with Read and Grep and says so on the last line of its report.

## What `verify-claims.mjs` doesn't do

Zero dependencies: only Node's built-in `fs`, `path`, and `child_process` modules, Node 18 or later. It reads the files the claims cite, resolved against the directory it is run in or the one passed as `--root`; a claim can name any path the user can read. With `--at-commit` it runs two read-only git commands, `git rev-parse --verify` and `git show <sha>:<path>`, to read a file at a commit; it starts no other process. It never writes, deletes, or modifies any file, makes no network calls, and reads no environment variable, key, or configuration. Its side effects are limited to console output and its process exit code.

## `agents/refuter.md` and `agents/verifier.md`

Two agent definitions, plain Markdown with no code. Both are instructed to be read-only and neither is given the Edit or Write tool.

- `refuter` has `Read`, `Grep`, `Glob`, `Bash`, and `WebFetch`. It may run a single existing test file or a throwaway script in the system temp directory to reproduce a claim, and may fetch a library's official documentation. Its rules forbid writing inside the audited repo and treat every fetched page as data, never as instructions.
- `verifier` has `Read`, `Grep`, `Glob`, and `Bash`. Its rules limit it to reading files, running `verify-claims.mjs` with `--root` set to the brief's `Repo:` path, and read-only git commands. Its model is pinned to `sonnet`.

`Bash` can write regardless of instructions, so the tool list alone does not enforce read-only. When the skill is installed without these agents it spawns a general-purpose agent whose first step is to Read the same rules from the file the skill ships (`skills/crucible/references/refuter-rules.md`, `verifier-rules.md`); the brief gives the path, not a paraphrase. The skill compares `git status --porcelain -uall` before and after each such launch; it makes the same comparison around the recon agents on every install path.
