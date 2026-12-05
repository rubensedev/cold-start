# GitHub Project

The Project holds two single-select fields that labels alone cannot enforce, because labels are flat strings and nothing stops `priority:P1` and `priority:P3` from coexisting on the same issue.

| Field | Options | Meaning |
| --- | --- | --- |
| `Priority` | P0, P1, P2, P3 | How much it matters, in the ranking documented in [triage.md](triage.md) |
| `Impact` | user-facing, internal | Who notices the change |

## Which one wins

The fields are the source of truth, because a single-select field cannot hold two answers. The labels mirror them so that priority is visible in the issue list and readable by any tool that only understands labels.

When they disagree, the field wins and the label is corrected. Do not "fix" the field to match a stale label.

## Setup

```bash
gh auth refresh -s project        # once, if the token lacks the project scope
node tools/setup-project.mjs      # create the project, its fields, and link this repository
node tools/setup-project.mjs --sync    # also put the open issues on the board
node tools/setup-project.mjs --check   # report only; exit 2 when something is pending
```

The script is idempotent: it finds the project by title, links the repository, creates only the fields that are missing, and adds only the issues that are not on the board yet. It never rewrites the options of an existing field, because that silently invalidates every value already selected — divergence is reported, and the option is added by hand.

A GitHub Project belongs to an account or an organisation, not to a repository; `--owner` defaults to the repository owner, and the repository is linked to it afterwards.

## Verifying

```bash
gh project list --owner <login>
gh project field-list <number> --owner <login>
```

## The whole triage setup, in order

```bash
gh auth refresh -s project                                  # once, if the token lacks project
node tools/apply-labels.mjs                                 # the taxonomy: type, status, priority, impact
node tools/setup-project.mjs --sync                         # the Project, its two fields, and the open issues
node tools/setup-branches.mjs                               # the integration branch and its protection
```

Three scripts, each idempotent, each safe to re-run after editing its table. In
that order, because the Project mirrors labels that have to exist first.

## Getting new issues onto the board

GitHub's own **Auto-add to project** is a project *workflow*, and the public API
exposes exactly one mutation for those: `deleteProjectV2Workflow`. No script can
create or enable one, so none here pretends to.

Three things do work, in this order:

1. **Auto-add, enabled once by hand.** `node tools/setup-project.mjs` reads the
   project's workflows and, when auto-add is missing, prints the exact URL and
   the filter to use (`is:issue is:open`). One click per board, forever.
2. **The intake workflow, when a credential exists.**
   `.github/workflows/triage.yml` adds every new issue to the board, but the
   workflow token cannot read a Projects v2 board: that needs the `project`
   scope, which no workflow token carries. Create a personal token with that
   scope, store it as the project token secret, and the step starts working.
   Without it the step skips itself instead of failing.
3. **`--sync`, for catching up.** `node tools/setup-project.mjs --sync` adds the
   open issues that are missing — after enabling the board, or whenever an issue
   was created outside the workflow.

**Item closed → `Status: Done`** is enabled by default on a new board; if a
closed issue still shows another status, that is the toggle to check.

## What the board cannot show you

The **Linked pull requests** column comes from GitHub's own issue ↔ pull request
link, and that link is created when a pull request with a closing keyword is
merged into the **default branch**. A repository that merges into an integration
branch and closes issues by hand keeps the column empty no matter how many pull
requests the issue has: the issue timeline records the cross-references, the
Project field does not.

To populate it, link the pull request from the issue's Development panel, or let
the release merge into the default branch do the closing.
