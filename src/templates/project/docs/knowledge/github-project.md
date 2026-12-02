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
gh auth refresh -s project     # once, if the token lacks the project scope
node tools/setup-project.mjs
```

The script is idempotent: it finds the project by title, links the repository, and creates only the fields that are missing. It never rewrites the options of an existing field, because that silently invalidates every value already selected.

## Verifying

```bash
gh project list --owner <login>
gh project field-list <number> --owner <login>
```
