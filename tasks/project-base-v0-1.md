# project-base v0.1 — guided, framework-agnostic project base CLI

Branch `feat/base-cli` from `main`. Feature issue: this repository's #1.

## Specs

- **S1** — El paquete debe contener "todo lo necesario para no empezar desde cero un proyecto".
- **S2** — "Que sea profesional e independiente de cualquier framework, sino que sea válido para cualquier proyecto que requiera una buena base profesional y con git y lo que eso conlleva."
- **S3** — Toma como referencia "los tags, el project de github, etc.": versionado SemVer con tags, releases y GitHub Project con campos de prioridad.
- **S4** — Nombre del paquete: "tal cuál el repositorio". `project-base` está ocupado en npm por un tercero (`1.0.2`), y el scope `@rubensedev/project-base` se descarta por decisión del owner (L8): el paquete publicado es `hot-start-gh`, libre en el registro. El repositorio, el manifiesto `project-base.json` y el binario `project-base` conservan el nombre corto.
- **S5** — `configure` para adoptar proyectos ya empezados (acordado explícitamente).
- **S6** — "No dejes nada pendiente": entrega completa, verificada, sin trabajo diferido salvo la publicación en npm, que es irreversible y requiere decisión explícita.
- **S7** — El modelo de actualización es el núcleo: manifiesto con versión y hash por archivo gestionado, comparación a tres bandas, ediciones locales preservadas, conflictos reportados y nunca sobrescritos en silencio, dry run antes de escribir (issue #1).
- **S8** — Cero contenido de producto y cero dependencias de runtime (issue #1, non-goals).

## Tasks

- **T1** — Núcleo: `render`, `manifest`, `questions`, `plan` + tests. (S7, S8) — `f6b807e`
- **T2** — Capas `docs` y `agents` con su checker ejecutable y tests. (S1, S2) — `6627ed7`
- **T3** — Capa `github`: issue forms, PR template, taxonomía de labels, script de Project. (S3) — `6627ed7`
- **T4** — Capas `ci`, `hooks` y `release`: workflows, hooks de git sin dependencias, release-please. (S2, S3) — `6627ed7`
- **T5** — Comandos `new`, `configure`, `upgrade` + tests de fixture. (S5, S7) — `6627ed7`, `a744135`
- **T6** — README, LICENSE, CHANGELOG, CI propia, dogfooding sobre este mismo repo y verificación completa. (S6) — `0b3e38a`, `9edb9f1`

## Evidence

- `npm test`: 74 tests, 74 pass, 0 fail.
- `node tools/check-docs.mjs`: `docs check: ok`, both in the package and in a freshly scaffolded project.
- `new` into a temp directory writes 32 files and the generated project passes its own docs check.
- Three-way upgrade observed by hand: `update` for an untouched file whose template moved, `keep` for a local edit, `conflict` for a file changed on both sides and left untouched, `--apply` writing only the safe changes, `--check` exiting 2 while a conflict is pending.
- `configure` preserves a pre-existing `docs/index.md`, refuses to manage it, and skips the whole generated corpus instead of shipping an incoherent one.
- `npm pack --dry-run`: 58 files, 33.3 kB, `bin/` and `src/` only.
- The package generates its own base (`9edb9f1`): it now runs on the documentation, hooks, labels, CI and release layers it ships, and `upgrade --check` reports it up to date.
- Hooks installed in this repository, and every commit after that point passed the generated `commit-msg` validator.


## Log

- **L1** (verbatim): «1. Nómbralo, tal cuál el repositorio. 2. Te dejo autónomo en este sentido. 3. De acuerdo. Quiero que este proyecto npm contenga todo lo necesario para no empezar desde cero un proyecto. Que sea profesional e independiente de cualquier framework, sino que sea válido para cualquier proyecto que requiera una buena base profesional y con git y lo que eso conlleva. Toma como ejemplo lo que hemos ido haciendo en zentrol, los tags, el project de github, etc. No dejes nada pendiente.»
- **L2** — Hallazgo del entorno: `npm view project-base` devuelve `1.0.2`, el nombre está tomado por un tercero. `@rubensedev/project-base` responde 404 (libre). Decisión autónoma: scope propio, mismo nombre, documentado en el README.
- **L3** — `gh auth status` informa ahora de los scopes `gist, project, read:org, repo, workflow`; la automatización de GitHub Projects que el issue daba por bloqueada pasa a ser entregable.
- **L4** — El repositorio es público y su issue #1 no puede nombrar proyectos privados; el paquete y su documentación se escriben como producto independiente.
- **L5** — Delegación intentada y descartada: los subagentes no pueden escribir fuera del árbol de la sesión (política de rutas), y saltarla por redirección de shell habría sido eludir un control de seguridad. Todo se hizo inline.
- **L6** — `configure` sobre un proyecto con enrutador propio dejaba el corpus generado sin registrar y rompía el checker. Decisión: se omite el corpus completo (documentos, config y checker) en ese caso, en lugar de entregar una mitad incoherente; `--force` sigue permitiendo tomar el control.
- **L7** — Licencias reducidas a `MIT` y `none`: el texto completo de Apache-2.0 y BSD-3 no se inventa, y una licencia a medias es peor que una declarada en el README.
- **L8** (verbatim): «Por cierto, como nombre del npm, usa, sehot-start-gh». Corrección inmediata del mismo owner: «Perdón, hot-start-gh». Decisión: el nombre publicado es `hot-start-gh`; el scope `@rubensedev` se descarta. Verificado contra el registro: `hot-start-gh` responde 404, libre.
