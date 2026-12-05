# agents layer: stop competing with Gentle AI ODD

Branch `fix/agents-no-competing-tasks` from `develop`. Delivery: `single-pr`. Runner: `npm test` and `node tools/check-docs.mjs`.

## Specs

- **S1** — «No quiero ninguna referencia a algo customizado que compita con odd o gentle-ai, prioridad a gentle-ai.» The `agents` layer does not generate `tasks/README.md`, `tasks/_template.md`, or any other package-owned work-tracking format or path that parallels ODD.
- **S2** — «Haz un research sobre ello, crea un issue…» Issue #45 captures the defect; this change implements its proposed fix.
- **S3** — «Permiso para ejecutar el issue hasta la creación del pr, no elimines el agent-handoff-open-work.md , déjalo tal dónde está aunque entre en el pr, yo me encargaré de eliminarlo en el futuro» Work proceeds through PR creation; `agent-handoff-open-work.md` remains at the repository root and is not deleted.
- **S4** — `AGENTS.md` (en/es) no longer mandates documents under `tasks/`. Large multi-session tracking is owned by Gentle AI ODD when installed; this package does not ship a parallel convention.
- **S5** — README’s `agents` layer row and non-goals state that workflow orchestration belongs to Gentle AI / ODD, not to hot-start-gh.
- **S6** — Dogfood: managed `tasks/README.md` and `tasks/_template.md` (and their baselines) are removed; the entire root `tasks/` tree (including historical logs) is gone. Manifest hashes stay consistent.
- **S7** — Scaffold/plan behaviour and checks observed green for the change.

## Tasks

- **T1** — Stop generating `tasks/*` from `src/layers/agents.mjs`; delete `src/templates/agents/tasks/`. (S1) · route: inline · status: done · commit: b280ffe
- **T2** — Rewrite en/es `AGENTS.md` templates: remove competing Multi-step / Trabajo de varios pasos section; add non-competing Gentle AI note. (S4) · route: inline · status: done · commit: b280ffe
- **T3** — Update README agents row + non-goals; questionnaire layer prompt. (S5, S1) · route: inline · status: done · commit: b280ffe
- **T4** — Dogfood root `AGENTS.md`, drop managed `tasks/README.md` + `_template.md` + baselines, refresh `hot-start-gh.json`; keep root `agent-handoff-open-work.md`. (S3) · route: inline · status: done · commit: b280ffe
- **T7** — Delete remaining root `tasks/` historical logs and empty `src/templates/agents/tasks/`. (S1, S6) · route: inline · status: done
- **T5** — Add/adjust tests; run `npm test` and `node tools/check-docs.mjs`. (S7) · route: inline · status: done · evidence: `npm test` 149 pass; `node tools/check-docs.mjs` ok · commit: b280ffe
- **T6** — Commit work unit(s), push, open PR linked to #45. (S2, S3) · route: inline · status: done · evidence: PR https://github.com/rubensedev/hot-start-gh/pull/46

## Log

- **L1** (verbatim): «Permiso para ejecutar el issue hasta la creación del pr, no elimines el agent-handoff-open-work.md , déjalo tal dónde está aunque entre en el pr, yo me encargaré de eliminarlo en el futuro»
- **L2** — Prior research session opened #45; approval recorded with the L1 instruction via `node tools/approve-issue.mjs 45 --instruction "…" --priority P1`.
- **L3** — Observed: `npm test` → 149 pass, 0 fail; `node tools/check-docs.mjs` → docs check: ok. Risk: none (docs/templates/layer wiring; no high-risk item).
- **L4** (verbatim): «1. Elimina la carpeta vacía y los archivos históricos también, no quiero ninguna referencia» — root `tasks/` and empty `src/templates/agents/tasks/` removed.

