# hot-start-gh

Every new project starts by rebuilding the same invisible infrastructure. This package ends that.

It generates a project's base from a guided questionnaire — documentation that stays true, an issue-first GitHub layer, CI that gates, git hooks, releases and agent conventions — and it keeps that base updatable instead of leaving a one-shot copy behind.

Framework-agnostic: nothing here assumes a language, a test runner or a framework. Commands come from your answers.

GitHub-first, and explicit about it: everything that touches a repository — issue forms, labels, the Project, the branching model, CI, releases — is built for GitHub. Six of the nine layers are GitHub-specific by design. `docs`, `agents` and `hooks` need nothing but `git`, and the generator itself never talks to a host.

## Install

```bash
npx hot-start-gh new my-project
```

> The name is free on npm, so the package, the repository, the manifest (`hot-start-gh.json`) and the CLI all use it.

Requires Node 20 or newer. `gh` is optional and only needed by the two GitHub setup scripts. Git is optional for scaffolding.

## Commands

### `new [dir]`

Scaffold a new project. Asks the questionnaire when run in a terminal; every answer also has a flag, and `--config <file>` takes a JSON file so a scaffold is reproducible.

```bash
hot-start-gh new my-project --yes                       # every default
hot-start-gh new my-project --config base.json          # reproducible
hot-start-gh new my-project --no-layer-project --license none
hot-start-gh new my-project --print                     # list files, write nothing
```

It refuses to write into a directory that already has files unless you pass `--force`. It never runs `git init` on its own; `--init-git` does that plus the hook setup.

A fresh scaffold writes no `package.json`, so a command that names a package-manager script — `npm test`, `pnpm run lint` — is refused with a message instead of becoming a red pipeline on the first push. Answer the command itself (`--test-command "node --test"`) or leave it empty; adopting a project that already has a `package.json` with `configure` accepts them, because there the script exists.

### `configure [dir]`

Adopt a project that already exists. Detects what is already there, asks only for what is missing, and **never overwrites a file it did not create**: existing files are reported as skipped, and `--force` is required to replace one. What it writes becomes managed, so `upgrade` works from then on.

```bash
hot-start-gh configure . --yes
```

### `upgrade [dir]`

Bring a generated project to the installed base version. Three-way comparison per managed file: your copy, the original from the version you scaffolded, the original of the version installed now.

- `update` — you never touched it and the base moved: it is rewritten.
- `keep` — you edited it and the base did not move: your edit stands, and the record of what the tool wrote stays the original, so a later upstream change still conflicts instead of overwriting you.
- `conflict` — both sides moved: reported, never overwritten, and the command exits with code `2`.
- `missing` — it was managed and disappeared: reported, not recreated behind your back.
- `rebaseline` — the project file is intact but its baseline copy is gone or damaged: `--apply` restores the copy so the file can be compared again.
- `removed` — the layer that generated it is off: reported while the file still exists, forgotten once you delete it. The tool never deletes your files.
- `unmanaged` — the base generates a file at that path and this project never owned it: reported, never touched, and never counted as pending.

Dry run is the default. Nothing is written without `--apply`.

```bash
hot-start-gh upgrade            # dry run, exit 2 when conflicts exist
hot-start-gh upgrade --apply    # write the safe changes
hot-start-gh upgrade --check    # CI gate: exit 2 when anything is pending
```

How the comparison works: the generated project carries `hot-start-gh.json` — the base version, the answers, and a sha256 of every managed file — plus `.hot-start-gh/baseline/`, the exact content that was generated. Commit both. The baseline copy answers "what did the tool write?"; the hash answers the same question even when that copy is missing, which is why a damaged baseline is repaired instead of leaving the file permanently unreviewable.

## What it generates

| Layer | Ships |
| --- | --- |
| `docs` | Knowledge router, knowledge doc, first ADR, and `tools/check-docs.mjs`, a dependency-free checker that fails when a document is unregistered or a link is broken |
| `agents` | `AGENTS.md` entry point and skill registry convention (no parallel work tracker; Gentle AI ODD owns that when present) |
| `github` | Issue forms for features and bugs with pre-flight checks, and a pull request template |
| `labels` | The label taxonomy — type, status, priority, impact — plus `tools/apply-labels.mjs` |
| `project` | `tools/setup-project.mjs`, which creates a GitHub Project with `Priority` and `Impact` single-select fields, and the documented triage flow |
| `branches` | `tools/setup-branches.mjs`: the integration branch exists, both long-lived branches require a pull request and refuse force-push and deletion, and merged pull requests delete their branch |
| `ci` | Checks workflow built from your own commands, and a documentation-check workflow |
| `hooks` | `.githooks/` with conventional-commit validation, lint, pre-push tests and a post-merge cleanup, plus `tools/setup-hooks.mjs` |
| `release` | release-please configuration, manifest and workflow, with the versioning policy written down |

Each layer is optional. Turning one off stops generating its files: `upgrade` reports them as `removed` and leaves the deletion to you, and the next run forgets the ones you deleted.

## Non-goals

- No product content: no domain models, no brand assets, no user-facing copy.
- Not a framework or a runtime dependency. After scaffolding, the CLI is not imported by your app.
- Not a configuration manager. It writes files once and can update the ones it owns.
- Not multi-host. GitLab, Gitea and Bitbucket are out of scope; a layer that claims otherwise would be untested optimism.
- Not a substitute for Gentle AI or ODD. Agent workflow orchestration and multi-session feature tracking belong there; this package does not ship a parallel tracker.

## Name, versioning and publication

The published package is `hot-start-gh`. Releases follow Semantic Versioning: `0.x` until an external project depends on the base, `1.0.0` at the first release worth pinning. The changelog is generated, never hand-written, and annotated tags carry `vX.Y.Z`.

## Development

```bash
npm test                        # unit tests
node tools/check-docs.mjs       # documentation check
```

There are no runtime dependencies, and there will not be any: the package must run with nothing but Node.

## Licence

MIT.
