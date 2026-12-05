# Contributing to hot-start-gh



## Quick path

1. Open an issue using one of the forms. Blank issues are disabled on purpose.
2. Wait until the issue carries `status:approved`.
3. Work on a branch named `type/short-description`, cut from `develop` (or from the branch your work depends on).
4. Open a pull request that links the approved issue and carries exactly one `type:*` label.

## Issue-first workflow

| Step | Who | Action |
| --- | --- | --- |
| 1. Intake | Anyone | Open a feature request or bug report form |
| 2. Triage | Maintainer | Confirm scope and evidence, then move the issue to `status:approved`, `status:blocked`, or close it |
| 3. Claim | Anyone | Comment on the approved issue before starting |
| 4. Deliver | Anyone | Open a pull request that references the issue |

A pull request is rejected when its linked issue is not approved. That rule is what keeps review focused: the discussion about whether to build something happens once, on the issue, not again on the diff.

## Labels

The taxonomy is applied with `node tools/apply-labels.mjs`. See [docs/knowledge/triage.md](docs/knowledge/triage.md) for what each level means.

| Axis | Labels |
| --- | --- |
| Type | `type:bug`, `type:feature`, `type:docs`, `type:refactor`, `type:chore`, `type:breaking-change` |
| Status | `status:needs-triage`, `status:in-review`, `status:approved`, `status:blocked`, `status:done` |
| Priority | `priority:P0`, `priority:P1`, `priority:P2`, `priority:P3` |
| Impact | `impact:user-facing`, `impact:internal` |
| Size | `size:exception` |

`status:approved` and `size:exception` are protected: only a maintainer applies them, and never as a side effect of another request.

## Branches

- `main` is the production branch. It receives merges only from a release.
- `develop` is where work integrates, and it is the base for new branches.
- Branch names match `^(feat|fix|chore|docs|style|refactor|perf|test|build|ci|revert)\/[a-z0-9._-]+$`.

## Commits

Conventional Commits, and the subject names the issue it belongs to:

```text
feat(scope): describe the change in the imperative mood (#12)
fix(scope): describe the defect that is now gone (#34)
chore(deps): bump the action that no issue tracks [no-issue]
```

The rule exists because the reference has to survive what happens to commits
afterwards: a squash, a rebase, a cherry-pick, a copy into a chat. A body
reference is lost; a subject reference is not. `[no-issue]` is the explicit way
out for work that genuinely belongs to no issue — Dependabot bumps, release
plumbing — and writing it is a decision, not a bypass.

The `commit-msg` hook enforces the convention, showing the problem and the
expected shape instead of failing silently.

## Pull requests

Use the pull request template. It asks for the linked issue, a summary grounded in the diff, and a test plan with the commands you actually ran. Put the single `type:*` on the pull request as a label, not in the body.

Keep pull requests reviewable. Around 400 changed lines is the point where review quality drops; past it, split the work or explain why it cannot be split.

## Commands

- Install: `npm install`
- Test: `npm test`
- Documentation: `node tools/check-docs.mjs`
