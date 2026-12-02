# project-base v0.1 — guided, framework-agnostic project base CLI

Branch `feat/base-cli` from `main`. Feature issue: this repository's #1.

## Specs

- **S1** — El paquete debe contener "todo lo necesario para no empezar desde cero un proyecto".
- **S2** — "Que sea profesional e independiente de cualquier framework, sino que sea válido para cualquier proyecto que requiera una buena base profesional y con git y lo que eso conlleva."
- **S3** — Toma como referencia "los tags, el project de github, etc.": versionado SemVer con tags, releases y GitHub Project con campos de prioridad.
- **S4** — Nombre del paquete: "tal cuál el repositorio". El nombre `project-base` está ocupado en npm por un tercero (`1.0.2`), por lo que se publica como `@rubensedev/project-base`; el nombre y el repo no cambian.
- **S5** — `configure` para adoptar proyectos ya empezados (acordado explícitamente).
- **S6** — "No dejes nada pendiente": entrega completa, verificada, sin trabajo diferido salvo la publicación en npm, que es irreversible y requiere decisión explícita.
- **S7** — El modelo de actualización es el núcleo: manifiesto con versión y hash por archivo gestionado, comparación a tres bandas, ediciones locales preservadas, conflictos reportados y nunca sobrescritos en silencio, dry run antes de escribir (issue #1).
- **S8** — Cero contenido de producto y cero dependencias de runtime (issue #1, non-goals).

## Tasks

- **T1** — Núcleo: `render`, `manifest`, `questions`, `plan` + tests. (S7, S8)
- **T2** — Capas `docs` y `agents` con su checker ejecutable y tests. (S1, S2)
- **T3** — Capa `github`: issue forms, PR template, taxonomía de labels, script de Project. (S3)
- **T4** — Capas `ci`, `hooks` y `release`: workflows, hooks de git sin dependencias, release-please. (S2, S3)
- **T5** — Comandos `new`, `configure`, `upgrade` + tests de fixture. (S5, S7)
- **T6** — README, LICENSE, CHANGELOG, CI propia, dogfooding sobre este mismo repo y verificación completa. (S6)

## Log

- **L1** (verbatim): «1. Nómbralo, tal cuál el repositorio. 2. Te dejo autónomo en este sentido. 3. De acuerdo. Quiero que este proyecto npm contenga todo lo necesario para no empezar desde cero un proyecto. Que sea profesional e independiente de cualquier framework, sino que sea válido para cualquier proyecto que requiera una buena base profesional y con git y lo que eso conlleva. Toma como ejemplo lo que hemos ido haciendo en zentrol, los tags, el project de github, etc. No dejes nada pendiente.»
- **L2** — Hallazgo del entorno: `npm view project-base` devuelve `1.0.2`, el nombre está tomado por un tercero. `@rubensedev/project-base` responde 404 (libre). Decisión autónoma: scope propio, mismo nombre, documentado en el README.
- **L3** — `gh auth status` informa ahora de los scopes `gist, project, read:org, repo, workflow`; la automatización de GitHub Projects que el issue daba por bloqueada pasa a ser entregable.
- **L4** — El repositorio es público y su issue #1 no puede nombrar proyectos privados; el paquete y su documentación se escriben como producto independiente.
