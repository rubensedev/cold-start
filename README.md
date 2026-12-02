# project-base

Every new project starts by rebuilding the same invisible infrastructure. This package ends that.

It generates a project's base from a guided questionnaire — documentation that stays true, an issue-first GitHub layer, CI that gates, git hooks, releases and agent conventions — and it keeps that base updatable instead of leaving a one-shot copy behind.

Framework-agnostic: nothing here assumes a language, a test runner or a framework. Commands come from your answers.

## Install

```bash
npx @rubensedev/project-base new my-project
```

> The unscoped name `project-base` is taken on npm by an unrelated package, so the published name is scoped. The repository keeps the short name.

Requires Node 20 or newer. `gh` is optional and only needed by the two GitHub setup scripts. Git is optional for scaffolding.

## Commands

### `new [dir]`

Scaffold a new project. Asks the questionnaire when run in a terminal; every answer also has a flag, and `--config <file>` takes a JSON file so a scaffold is reproducible.

```bash
project-base new my-project --yes                       # every default
project-base new my-project --config base.json          # reproducible
project-base new my-project --no-layer-project --license Apache-2.0
project-base new my-project --print                     # list files, write nothing
```

It refuses to write into a directory that already has files unless you pass `--force`. It never runs `git init` on its own; `--init-git` does that plus the hook setup.

### `configure [dir]`

Adopt a project that already exists. Detects what is already there, asks only for what is missing, and **never overwrites a file it did not create**: existing files are reported as skipped, and `--force` is required to replace one. What it writes becomes managed, so `upgrade` works from then on.

```bash
project-base configure . --yes
```

### `upgrade [dir]`

Bring a generated project to the installed base version. Three-way comparison per managed file: your copy, the original from the version you scaffolded, the original of the version installed now.

- A file you never touched is updated.
- A file you edited is preserved, and reported as kept.
- A file you edited that also changed upstream is a **conflict**: reported, never overwritten silently, and the command exits with code `2`.
- A new question in the target version is reported; answer it with `--field key=value`.

Dry run is the default. Nothing is written without `--apply`.

```bash
project-base upgrade            # dry run, exit 2 when conflicts exist
project-base upgrade --apply    # write the safe changes
project-base upgrade --check    # CI gate: exit 2 when anything is pending
```

How the comparison works: the generated project carries `project-base.json` — the base version, the answers, and a sha256 per managed file — plus `.project-base/baseline/`, the exact content that was generated. Commit both. That is what makes "did the project diverge?" answerable without guessing.

## What it generates

| Layer | Ships |
| --- | --- |
| `docs` | Knowledge router, knowledge doc, first ADR, and `tools/check-docs.mjs`, a dependency-free checker that fails when a document is unregistered or a link is broken |
| `agents` | `AGENTS.md` entry point, skill registry convention, work-tracking convention with its template |
| `github` | Issue forms for features and bugs with pre-flight checks, and a pull request template |
| `labels` | The label taxonomy — type, status, priority, impact — plus `tools/apply-labels.mjs` |
| `project` | `tools/setup-project.mjs`, which creates a GitHub Project with `Priority` and `Impact` single-select fields |
| `ci` | Checks workflow built from your own commands, and a documentation-check workflow |
| `hooks` | `.githooks/` with conventional-commit validation, lint, pre-push tests and a post-merge notice, plus `tools/setup-hooks.mjs` |
| `release` | release-please configuration, manifest and workflow, with the versioning policy written down |

Each layer is optional. Disabling one removes its files entirely — there is no dead configuration left behind.

## Non-goals

- No product content: no domain models, no brand assets, no user-facing copy.
- Not a framework or a runtime dependency. After scaffolding, the CLI is not imported by your app.
- Not a configuration manager. It writes files once and can update the ones it owns.

## Name, versioning and publication

The published package is `@rubensedev/project-base`. Releases follow Semantic Versioning: `0.x` until an external project depends on the base, `1.0.0` at the first release worth pinning. The changelog is generated, never hand-written, and annotated tags carry `vX.Y.Z`.

## Development

```bash
npm test                        # unit tests
node tools/check-docs.mjs       # documentation check
```

There are no runtime dependencies, and there will not be any: the package must run with nothing but Node.

## Licence

MIT.
