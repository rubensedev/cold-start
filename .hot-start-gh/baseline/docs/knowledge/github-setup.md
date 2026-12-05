# GitHub setup

The repository relies on four scripts and two browser steps. Run them in the
order below, once per repository, from a clone with `gh` authenticated. Every
script is idempotent: running it again reports what already holds and changes
nothing, so a half-finished setup is resumed by starting again at step 1.

## Checklist

| # | Step | Who runs it |
| --- | --- | --- |
| 1 | Install the git hooks | `node tools/setup-hooks.mjs` |
| 2 | Apply the label taxonomy | `node tools/apply-labels.mjs` |
| 3 | Create the Project and sync the open issues | `node tools/setup-project.mjs --sync` |
| 4 | Enable **Auto-add to project** | a human, in the browser — no script can |
| 5 | Store the project token, or accept the catch-up | a human creates the token; `gh secret set` stores it |
| 6 | Sync the new issues while auto-add is off | `node tools/setup-project.mjs --sync` |
| 7 | Create the integration branch and protect both | `node tools/setup-branches.mjs` |

## 1. Install the git hooks

```bash
node tools/setup-hooks.mjs
```

Points `core.hooksPath` at `.githooks`, so commit messages are validated and
merged branches are pruned locally after a merge.

## 2. Apply the label taxonomy

```bash
node tools/apply-labels.mjs
```

Creates the `type:`, `status:`, `priority:` and `impact:` labels. Nothing after
this works without them: the Project mirrors these labels, and the intake
workflow applies them to every new issue.

## 3. Create the Project, its fields, and the board entries that already exist

```bash
gh auth refresh -s project       # once, if the token lacks the project scope
node tools/setup-project.mjs --sync
```

Creates the project, links this repository, creates the `Priority` and `Impact`
fields, and adds every open issue that is not on the board yet.

## 4. Enable Auto-add to project — in the browser

This is the one step with no script, no `gh` command and no API call. The public
API exposes `deleteProjectV2Workflow` for project workflows and nothing else: no
mutation creates or enables one, so a script here could only pretend to.

1. Open the project's workflow settings, using the URL that matches who owns the
   project:

   - user-owned project: `https://github.com/users/<owner>/projects/<number>/workflows`
   - organisation-owned project: `https://github.com/orgs/<org>/projects/<number>/workflows`

   `<number>` is the digits after `/projects/`. `gh project list --owner <login>`
   prints the number when it is not known; `node tools/setup-project.mjs` prints
   the whole URL, already filled in, every time the workflow is missing.

2. Enable **Auto-add to project** and set its filter to `is:issue is:open`, so
   every open issue lands on the board and nothing else does.

`node tools/setup-project.mjs` reads the project's workflows and reports whether
auto-add is enabled. It reports `auto-add: "Auto-add to project" is enabled`
when it is, and the URL and filter above when it is not.

### When the agent cannot click

An agent can run every script on this page and cannot complete step 4: there is
no API for it, and no agent has a browser in the loop unless somebody hands it
one. That makes this a handoff, never an omission.

- The agent states in its answer that **Auto-add to project is still disabled**,
  and gives the URL and the filter, already filled in.
- The human opens that URL, enables the workflow, and says it is done.
- The step is **never silently skipped**, and never reported as done when it is
  not. A board that stays empty is the symptom of this step being skipped.

If the project is already trusted, enable it before the first issue is filed:
every issue created before this step is missing from the board until step 6 runs.

## 5. Store the `PROJECT_TOKEN` secret, or accept the skip

`.github/workflows/triage.yml` has a board step that adds each new issue to the
project. It only runs when a token with the `project` scope is available,
because the workflow's own `GITHUB_TOKEN` cannot read or write a Projects v2
board.

A human creates the token in the browser (Settings → Developer settings →
Personal access tokens, with the `project` scope, or a fine-grained token with
project read and write), then stores it without ever pasting it into a
conversation, an issue or a file:

```bash
gh secret set PROJECT_TOKEN       # then paste the token when prompted
```

Without `PROJECT_TOKEN` the board step **skips itself**: the workflow still marks
the issue `status:needs-triage`, nothing fails, and no issue reaches the board.
That silent skip is the reason steps 4 and 6 exist.

## 6. Catch up the new issues while auto-add is off — temporary

```bash
node tools/setup-project.mjs --sync
```

`--sync` adds the open issues that are missing from the board.

It is a **temporary catch-up, not a substitute** for step 4: it runs only when a
person remembers to run it, so every issue created between two runs sits off the
board until the next one. Until auto-add is enabled, re-run it for every new issue.

Once step 4 is done the command stays useful — it repairs board items somebody
removed by hand, and it is what step 3 uses — but nothing depends on running it
after each issue.

## 7. Create the integration branch and protect both branches

```bash
node tools/setup-branches.mjs
```

Creates the integration branch, protects it and the default branch, and enables
delete-branch-on-merge. It needs `gh` authenticated with the `repo` scope and
admin on the repository.

## Checking the result

```bash
node tools/setup-project.mjs --check   # exits 2 when a field or a board item is missing
node tools/setup-branches.mjs --check  # exits 2 when a branch or a protection is missing
```

`--check` reports the project, its fields and the board items, and says nothing
about a project workflow that is disabled: step 4 is verified by opening the URL
above, or by watching whether a newly filed issue appears on the board on its
own.

The board's fields, what they mean and how they relate to labels are documented
in [github-project.md](github-project.md).
