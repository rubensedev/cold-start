# Branching model

Two long-lived branches and short-lived work branches. Nothing else is permanent.

## The two long-lived branches

| Branch | Role |
| --- | --- |
| `{{defaultBranch}}` | What the world consumes. It receives merges only when a release is cut. |
| `{{integrationBranch}}` | Where work integrates. Every work branch is cut from here. |

Neither accepts a direct push once protection is applied: a pull request is the
only way in, and deleting or force-pushing either one is refused.

## Work branches

Cut from `{{integrationBranch}}`, name them `type/short-description`, and let the
pull request carry the review. Types match the commit convention: `feat`, `fix`,
`docs`, `refactor`, `chore`.

## Cleanup, and where it happens

Remote branches delete themselves: the repository setting
`delete_branch_on_merge` removes the head branch as soon as its pull request
merges. That is GitHub's job, and no script here is needed for it.

One thing follows the **default** branch, not this model: a pull request links to
its issue, and closes it, only when its base is the repository default. If
production is the default and work integrates on an integration branch, the
Project's *Linked pull requests* column stays empty and issues are closed by
hand. [github-project.md](github-project.md) has the table and the trade-off.

Local branches cannot be deleted from GitHub — it cannot reach your disk. The
`post-merge` hook does that: after every merge or pull it fetches with `--prune`
and deletes the local branches already contained in `{{integrationBranch}}`. It
uses `git branch -d`, which refuses to delete a branch with unique commits, so a
typo cannot lose work.

## Applying the model to a repository

```bash
node tools/setup-branches.mjs          # create the integration branch, protect both, enable prune-on-merge
node tools/setup-branches.mjs --check  # report only; exit 2 when something is pending
```

It needs `gh` authenticated with the `repo` scope and admin on the repository.
Running it twice is safe: it reports what already holds and changes nothing.

What the protection says, and why:

- **A pull request is required.** Even when nobody else reviews it, the diff and
  the checks are visible before the branch moves.
- **Zero approving reviews are required.** A solo maintainer is not locked out;
  a team can raise the number in the repository settings.
- **Force-push and deletion are refused.** Published history stays published.
- **Admins are not exempt.** Protection you can ignore is documentation, not a
  control — but a repository owner can still lift it deliberately, which is the
  difference between a guardrail and a trap.

## When the two cleanups meet

`gh pr merge --delete-branch` also deletes the local copy after merging. If the
hook got there first, gh reports `branch '...' not found` and exits non-zero
while the merge has already landed. Nothing is wrong: the hook was faster. Use
`gh pr merge` without the flag and let the hook own the local side, or keep the
flag and read that message as success.
