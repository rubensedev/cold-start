# Agent handoff — open work after 0.2.0 review

Branch for the live Autolink delivery: `feat/autolink-references` from `develop`.
Target: `rubensedev/hot-start-gh`.

This document is for an AI agent (or human) resuming the issue-first execution of the gaps found in the exhaustive 0.2.0 review. Read it end-to-end before changing anything. Prefer this over chat history.

## Non-negotiables (project + this handoff)

1. Read [docs/index.md](../docs/index.md), then the owning doc for the question.
2. Only `status:approved` authorises implementation. Approve with:

```bash
node tools/approve-issue.mjs <issue>... --instruction "<exact human sentence>"
```

3. Never claim a check passed unless you ran it and saw the result.
4. Never read/print/commit secrets (`.env`, keys, tokens, credentials).
5. Delivery mode for this thread: **PR → stop for human review of CI → merge only when the human says so**. Do not merge unless the human explicitly asks.
6. After template changes: `node bin/hot-start-gh.mjs upgrade --apply`, then re-run `npm test` and `node tools/check-docs.mjs`.
7. Work language for code/docs/commits/tests: English. Conversation with this human: Spanish.

## What is done (verified)

| Unit | Evidence |
| --- | --- |
| PR #42 — #33/#34/#35 (Node pin, portable `git init`, `next:` cleanup) | Merged into `develop` |
| PR #43 — #37 gh seam, #30 runbook, #40 configurable taxonomy | Merged into `develop` (`c4d16c6`) |
| #28 Autolink implementation (source + tests + dogfood) | Local: `npm test` **157/157**, `check-docs` **ok**. Pending: commit + PR (no merge) |
| Portable test runner for CI | `tools/run-tests.mjs`; `package.json` → `node tools/run-tests.mjs`. Fixes Linux Node 20 glob failure |
| #28 approval | `approve-issue.mjs` recorded; finish Autolink; **do not merge until pipeline report** |

### #28 behaviour shipped in the working tree

- Questionnaire: `autolinkPrefix` / `autolinkUrl` (`--autolink-prefix`, `--autolink-url`).
- Managed script: `tools/setup-autolinks.mjs` (create + `--check`, idempotent, via `gh` API).
- Docs: `docs/knowledge/github-project.md` describes the reference and `--check`.
- `next:` after `new` lists `node tools/setup-autolinks.mjs` only when the project layer is on **and** both answers are set.

## Pipeline diagnosis (why checks look broken)

Checks **do run** on `push`/`pull_request`. Recent failures on `develop` and on PR #42/#43:

```text
npm test
→ Could not find '.../test/**/*.test.mjs'
```

**Cause:** root `package.json` had

```json
"test": "node --test \"test/**/*.test.mjs\""
```

On GitHub Actions (Ubuntu, Node 20) the quoted nested glob is **not** expanded, so Node looks for a literal path and exits 1. Locally (Windows, Node 22) the same script often passes, which hid the defect.

**Fix in this branch:** `tools/run-tests.mjs` recursively finds `*.test.mjs` and passes explicit paths to `node --test`. `npm test` calls that runner.

**Workflows present:** `.github/workflows/checks.yml`, `docs.yml`, `triage.yml`, `release.yml`.
`checks` and `documentation` both fire; `checks` was the red one. `documentation` was green on the same merges.

After the Autolink PR is open, wait for Actions on that PR. If `checks` is green, the root cause is fixed. If still red, open the failed job log before changing anything else.

## Open issues and recommended order

| Issue | State | Notes |
| --- | --- | --- |
| **#28** Autolink | `status:approved` | Finish commit + PR to `develop`; **do not merge** until human reviews CI |
| **#29** Linked PRs | needs triage/approval | Workflow + optional `type/<number>-slug` branch naming |
| **#31** setup/doctor | needs triage/approval | Aggregator after #28/#29 scripts exist |
| **#32** `es` localization | needs triage/approval | Full Spanish corpus + tests |
| **#38** Improvement backlog | needs triage | Epic; close/update children as they finish |
| **#1** Original feature | in-review | Leave until first release |

Do **not** invent priority rankings. Use the repository defaults / questionnaire taxonomy (`P0`–`P3`, impact) and maintainer assignment.

## Exact next steps for the next agent

### A. Close the Autolink delivery unit (if not already on GitHub)

Working directory: repository root of `hot-start-gh`.
Branch: `feat/autolink-references`.

1. Confirm clean verification:

```bash
npm test
node tools/check-docs.mjs
```

2. Commit in reviewable Conventional Commit slices (suggested):

- `feat(project): add GitHub Autolink references setup (#28)`
- `fix(test): run the suite through a portable file discovery runner`

Include dogfood outputs (`tools/setup-autolinks.mjs`, baselines, `hot-start-gh.json`) with the Autolink commit.

3. Push and open a PR **base `develop`**, **head `feat/autolink-references`**, with `Closes #28`, type `feature`, and the observed test plan. Apply `type:feature` if the target expects it.

4. **Stop. Do not merge.** Report the PR URL and the Actions status for `checks` / `documentation`.

### B. After the human merges #28

1. Fast-forward local `develop`.
2. Approve and implement **#29** (Linked PRs + numbered branch option).
3. Then **#31** (setup/doctor aggregator).
4. Then **#32** (`es` localization).
5. Update/close **#38** as children complete; leave **#1** until release.

### C. If the human asks to continue without merging

Do not start #29 on top of an unmerged Autolink branch unless they explicitly want stacked work. Prefer waiting for `develop` to absorb #28 so #31 can see `setup-autolinks`.

## Specs for #28 (verbatim intent)

- Support GitHub Autolink references (Settings → Autolink references).
- Idempotent script like `setup-project.mjs`, via `gh api repos/{owner}/{repo}/autolinks`, with `--check`.
- Questionnaire answers for prefix + URL template.
- Knowledge/docs so an agent knows to run it.
- `next:` lists `setup-autolinks` when configured.

## Risk notes

- Changing root `npm test` is high-impact for CI: verify on the PR Actions run, not only locally.
- Autolink creation needs repo admin via `gh`; `--check` must remain usable without mutating.
- Do not reintroduce a quoted `test/**/*.test.mjs` glob as the only discovery mechanism.
- RDD is disabled for this clone after `lens_context_budget_exceeded`; do not re-enable unless the human asks.

## Commands cheat sheet

```bash
npm test
node tools/check-docs.mjs
node bin/hot-start-gh.mjs upgrade --apply
node tools/approve-issue.mjs <n> --instruction "<exact sentence>"
gh pr create --base develop --head feat/autolink-references
gh run list --branch feat/autolink-references --limit 10
gh run view <id> --log-failed
```

## Live delivery status (PR #44)

- PR: https://github.com/rubensedev/hot-start-gh/pull/44
- Base: `develop` · Head: `feat/autolink-references`
- Actions observed: `checks` **SUCCESS**, `documentation` **SUCCESS** (runs 47503116060 / 47503115987)
- Merge: **blocked by human request** — do not merge until the human says so
- Issue #28 remains OPEN until merge closes it

## Log

- **L1** (verbatim human): «Vuelve a intentarlo hasta terminar este bloque, en el próximo pr, créalo pero para» — later clarified as PR normal to `develop`, **do not merge**, stop with a report of done/remaining, diagnose pipelines, and create a complete MD for AI agents.
- **L2** — CI root cause confirmed from Actions run `47500582396`: quoted nested glob under Node 20.
- **L3** — Local verification before PR: `npm test` 157 pass / 0 fail; `check-docs` ok; dogfood added root `tools/setup-autolinks.mjs`.
