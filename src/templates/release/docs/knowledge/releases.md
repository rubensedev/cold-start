# Releases

## Versioning

Semantic Versioning, `MAJOR.MINOR.PATCH`.

- `0.x` while the project is not installable yet: everything may change, and nothing is promised.
- `1.0.0` at the first release worth pinning to.
- `PATCH` for fixes, `MINOR` for behaviour added backwards-compatibly, `MAJOR` for a break someone else will feel.

The version is never edited by hand. It is the output of the release process.

## How a release happens

1. Work integrates on `{{integrationBranch}}`, and every merge there carries a
   Conventional Commit message.
2. When a release is cut, `{{integrationBranch}}` merges into
   `{{defaultBranch}}`. A merge brings the whole history with it, so the commits
   reach the release branch — they do not have to be replayed there.
3. The release workflow, triggered by a push to `{{defaultBranch}}`, opens (and
   later updates) a release pull request against `{{defaultBranch}}`: the version
   bump and the new `CHANGELOG.md` section.
4. Merging that pull request writes the annotated tag `vX.Y.Z`, rewrites the
   changelog from the commits, and creates the GitHub Release.

The release pull request targets that branch explicitly — `target-branch` is set
in the workflow — because the action otherwise follows the repository's default
branch. When production and integration are different branches, those two are
not the same, and a release workflow that drifts to the default branch opens its
release pull request in the wrong place.

If the integration branch *is* the default branch, step 2 disappears and the
release pull request simply targets it.

So the release notes are the changelog section for that version, and the
changelog is generated from the commits — never hand-written, never edited
afterwards.

## Branches

`{{defaultBranch}}` receives merges only when a release is cut. Day-to-day work integrates on `{{integrationBranch}}`.

## Verifying a release

```bash
git tag --list 'v*'
gh release list
```

A release that exists as a tag but not as a GitHub Release means the workflow stopped halfway: check the run, then create the release rather than moving the tag.

## What does not belong here

- A version bump without a release: that is a commit that lies about what shipped.
- A changelog edited to say something the commits do not say.
- A release that skips the checks: the tag must point at a commit where the checks were green.
