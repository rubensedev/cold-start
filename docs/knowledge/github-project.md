# GitHub Project

The Project holds two single-select fields that labels alone cannot enforce, because labels are flat strings and nothing stops `priority:P0` and `priority:P3` from coexisting on the same issue.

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

The order is owned by [github-setup.md](github-setup.md): that is the checklist
to follow, including the two steps no script can run. In short, and in that
order:

```bash
gh auth refresh -s project                                  # once, if the token lacks project
node tools/setup-hooks.mjs                                  # the git hooks
node tools/apply-labels.mjs                                 # the taxonomy: type, status, priority, impact
node tools/setup-project.mjs --sync                         # the Project, its two fields, and the open issues
node tools/setup-branches.mjs                               # the integration branch and its protection
```

Four scripts, each idempotent, each safe to re-run after editing its table. In
that order, because the Project mirrors labels that have to exist first.

## Autolink references

An autolink reference turns a short key into a link, everywhere GitHub renders text: write the key in an issue, a commit message or a pull request and the tracker item it names is one click away. It is a pair — a key prefix and the URL template it expands to, where `<num>` stands for the number typed after the prefix. No autolink reference is configured, so `node tools/setup-autolinks.mjs` reports that and changes nothing.

```bash
node tools/setup-autolinks.mjs           # create the reference if it is missing
node tools/setup-autolinks.mjs --check   # report only; exit 2 when the reference is missing
```

The script is idempotent: it lists the references the repository already has and only creates the one these answers name, matching it by key prefix. Running it a second time reports the reference and changes nothing. It needs admin on the repository, because an autolink reference is a repository setting and no pull request can carry one.

With no pair configured the script says so and exits 0: nothing is missing when nothing was asked for.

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
link, and that link only exists for pull requests whose base is the repository's
**default branch**. It is not about merging: an open pull request that names an
issue and targets the default branch is already linked, and a merged one that
targeted another branch never is.

That makes the column a consequence of a convention, not of a setting:

| Convention | Linked pull requests | Issues close themselves |
| --- | --- | --- |
| The **default branch is the integration branch** (`develop`) | Populated | Yes, with a closing keyword |
| The **default branch is production** (`main`) and work integrates on `develop` | Empty | No: close the issue by hand, or let the release merge do it |

Both are legitimate. The first buys a board that explains itself; the second
buys a production branch that never receives unplanned work. Pick one on
purpose — `gh repo edit --default-branch <branch>` moves the landing branch, and
the table above is the whole cost.

If you keep production as the default and want the column, link the pull request
from the issue's Development panel. GitHub exposes no API for that link, so no
script here can do it for you.
