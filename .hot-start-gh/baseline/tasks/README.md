# Task documents

A task document exists for work that spans more than one sitting, or that will outlive the conversation that started it. It is written before the first change and updated as the work moves.

One file per feature: `tasks/<feature>.md`.

## Shape

```text
# <feature>

Branch `<branch>` from `<base>`.

## Specs

- **S1** — <the requirement, quoting the requester verbatim where the wording matters>
- **S2** — ...

## Tasks

- **T1** — <one line per task, naming the specs it satisfies>
- **T2** — ...

## Log

- **L1** (verbatim): <what was asked, quoted exactly>
- **L2** — <a decision, with its reason and the evidence that supports it>
```

## Rules

- **Specs quote, they do not summarise.** A spec that paraphrases the request loses the exact string, the exact error message or the exact example that the verification will check.
- **Tasks name their specs.** A task that satisfies no spec is work nobody asked for.
- **The log is append-only.** Corrections are new entries, never edits to older ones, so the history of a requirement stays readable.
- **A changed requirement rewrites the affected spec and reopens its task.** It does not silently rewrite the whole document.
- Done means observed: a task is closed when its outcome and its checks were seen, not when the code was written.
