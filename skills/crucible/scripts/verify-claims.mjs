#!/usr/bin/env node
// Checks claims about a repository by exact text match. No network, no dependencies, writes nothing.
//
//   node verify-claims.mjs [--root <dir>] [--at-commit] < claims
//
// Input (stdin), one claim per line:
//   <id> <path>:<line> — `<literal text>` [@<sha>]
//   <id> <path>:<line> — <description> [@<sha>]
// Paths resolve against --root (default: the current directory). Files are read from the working
// tree. With --at-commit, a claim that ends in @<sha> is read at that commit instead
// (`git show <sha>:<path>`), and its output line carries the @<sha>.
//
// Output (stdout), one line per claim, in input order:
//   <id> VERIFIED <path>:<line>
//   <id> CORRECTED <path>:<line> → <path>:<new line> — <that line's text>
//   <id> REJECTED <path>:<line> — path not found
//   <id> REJECTED <path>:<line> — text not in file; line reads: <the cited line's text>
//   <id> UNSURE <path>:<line> — candidates <line>, <line> — text on <n> lines
//   <id> UNSURE <path>:<line> — description; line reads: <the cited line's text>
//   <id> UNSURE <path>:<line> — <another reason the script could not settle it>
// The text is literal only when all of it is one backticked span, which may itself hold backticks.
// A literal claim is settled here; whitespace runs count as one space. A description is never
// judged: the script confirms the path and the line, and a reader settles the rest.
//
// Exit 0 when it ran, whatever the verdicts. Exit 2 on a usage error or input with no claim line.
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const CLAIM = /^(\S+)\s+(.+?):(\d+)\s+[—–-]+\s+(.+)$/;
const SHA = /\s@([0-9a-f]{7,40})$/;

const norm = (s) => s.replace(/\s+/g, " ").trim();
const clip = (s) => norm(s).split(" ").slice(0, 12).join(" ");

function fail(message) {
  console.error(`verify-claims: ${message}`);
  console.error("usage: node verify-claims.mjs [--root <dir>] [--at-commit] < claims");
  process.exit(2);
}

function git(root, args) {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

function parse(raw) {
  const m = raw.match(CLAIM);
  if (!m) return null;
  let rest = m[4].trim();
  const sha = rest.match(SHA)?.[1];
  if (sha) rest = rest.replace(SHA, "").trim();
  const literal = rest.match(/^`(.+)`$/)?.[1];
  return { id: m[1], path: m[2], line: Number(m[3]), sha, literal };
}

function verify(claim, root, atCommit) {
  const sha = atCommit ? claim.sha : undefined;
  const at = `${claim.path}:${claim.line}${sha ? ` @${sha}` : ""}`;
  const say = (verdict, detail) => `${claim.id} ${verdict} ${at}${detail ? ` ${detail}` : ""}`;

  let source;
  if (sha) {
    if (git(root, ["rev-parse", "--verify", "--quiet", `${sha}^{commit}`]) === null) {
      return say("UNSURE", `— cannot read commit ${sha}: not a git repository, or no such commit`);
    }
    source = git(root, ["show", `${sha}:./${claim.path}`]);
  } else {
    const file = resolve(root, claim.path);
    source = statSync(file, { throwIfNoEntry: false })?.isFile() ? readFileSync(file, "utf8") : null;
  }
  if (source === null) return say("REJECTED", "— path not found");

  const lines = source.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  const cited = lines[claim.line - 1];
  const reads = cited === undefined ? `file has ${lines.length} lines` : `line reads: ${clip(cited)}`;

  if (!claim.literal) return say("UNSURE", `— description; ${reads}`);

  const want = norm(claim.literal);
  if (cited !== undefined && norm(cited).includes(want)) return say("VERIFIED");
  const hits = lines.flatMap((text, i) => (norm(text).includes(want) ? [i + 1] : []));
  if (hits.length === 0 && want.includes("`")) return say("UNSURE", `— several quoted spans, or a quote that holds a backtick; ${reads}`);
  if (hits.length === 0) return say("REJECTED", `— text not in file; ${reads}`);
  if (hits.length === 1) return say("CORRECTED", `→ ${claim.path}:${hits[0]} — ${clip(lines[hits[0] - 1])}`);
  return say("UNSURE", `— candidates ${hits.join(", ")} — text on ${hits.length} lines`);
}

const args = process.argv.slice(2);
let root = process.cwd();
let atCommit = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--at-commit") atCommit = true;
  else if (args[i] === "--root" && args[i + 1]) root = args[++i];
  else fail(`unknown argument ${args[i]}`);
}
if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) fail(`--root is not a directory: ${root}`);
if (process.stdin.isTTY) fail("no claims on stdin");

let input;
try {
  input = readFileSync(0, "utf8");
} catch (e) {
  fail(`unreadable input — ${e.message}`);
}
const rows = input.split(/\r?\n/).map((raw) => raw.trim()).filter(Boolean);
const claims = rows.map(parse);
if (!claims.some(Boolean)) fail("no claim line in the input");

for (const [i, claim] of claims.entries()) {
  console.log(claim ? verify(claim, root, atCommit) : `${rows[i].split(/\s+/)[0]} UNSURE — not a claim line: ${rows[i]}`);
}
