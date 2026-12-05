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

## The one step no script can do

GitHub creates a Project's built-in workflows from the interface, not the API.
Open the Project, `⋯` → **Workflows**, and enable:

- **Auto-add to project**: filter `is:issue is:open` — every new issue lands in
  the board without a human memory in the loop.
- **Item closed** → `Status: Done` — the board reflects reality for free.

Do it once per Project. Everything else about triage is reproducible from the
repository, which is the point: no setup lives only in somebody's head.
