# deving-base v1 — renombre completo, ramas protegidas y versión estable

Branch `feat/deving-base-v1` desde `feat/base-cli`; después `develop` se convierte en la rama de integración.

## Specs

- **S1** — «Cambia todo a deving-base, para evitar confusiones». El nombre del paquete, el binario, el manifiesto (`deving-base.json`), el directorio de estado (`.deving-base/`), la ayuda, los mensajes de error, las plantillas, la documentación y los tests dicen `deving-base`. Las referencias a `project-base` solo sobreviven donde son historia —el Log de `tasks/project-base-v0-1.md` y el CHANGELOG— y en la URL de GitHub hasta que el repositorio se renombre.
- **S2** — «Si ya no necesitas los reportes, elimínalos». Los dos reportes temporales desaparecen del árbol, y el conocimiento durable que contenían queda guardado en Engram antes del borrado.
- **S3** — «Sería interesante crear una rama develop y la protección de ramas clave». Existe `develop`, el modelo de ramas está escrito en la documentación, y `main` y `develop` están protegidas en GitHub: PR obligatorio, sin force-push, sin borrado.
- **S4** — «Continua autónomamente hasta una versión estable y usable de este proyecto». Cada defecto de la revisión queda corregido o documentado explícitamente como comportamiento intencional; la suite pasa desde cualquier checkout y en Linux; la documentación y la ayuda describen lo que el código hace; scaffold, upgrade y empaquetado verificados de extremo a extremo.
- **S5** — «SI algo clave requiere de una revisión humana me lo dices». La publicación en npm, el renombre del repositorio en GitHub y cualquier regla de protección que cambie el flujo de entrega se reportan como decisión humana; no se ejecutan en silencio.

## Tasks

- **T1** — Borrar los dos reportes después de guardar su conocimiento durable. (S2)
- **T2** — Renombrar binario, manifiesto, estado, ayuda, plantillas, docs y tests a `deving-base`. (S1)
- **T3** — Regenerar el manifiesto y el baseline propios y probar `upgrade --check` limpio. (S1, S4)
- **T4** — Suite portable (sin rutas absolutas) y un solo workflow de CI con nombre único. (S4)
- **T5** — Corregir la corrupción de estado de `configure`: reutilizar las respuestas guardadas. (S4)
- **T6** — Corregir el modelo de actualización: `unverifiable` aplicable, verificación de hash, `--check` que ve `unmanaged`, y la promesa de `removed`. (S4)
- **T7** — Errores de parseo de banderas y de sistema de archivos con mensajes accionables. (S4)
- **T8** — Alinear README y ayuda con el comportamiento real. (S4)
- **T9** — Versión estable: verificación completa y evidencia registrada. (S4)
- **T10** — `develop`, modelo de ramas documentado y protección de `main` y `develop`. (S3)
- **T11** — Reportar las decisiones humanas: publicación en npm y renombre del repositorio. (S5)

## Log

- **L1** (verbatim): «Cambia todo a deving-base, para evitar confusiones. Si ya no necesitas los reportes, elimínalos. Sería interesante crear una rama develop y la protección de ramas clave? Continua autónomamente hasta una versión estable y usable de este proyecto. SI algo clave requiere de una revisión humana me lo dices»
- **L2** — Antes de borrar los reportes se guardaron en Engram los hallazgos durables del frente de producto (`zentrol/backlog/evidence-based-issues`, revisión 5), incluidos los tres datos que solo estaban en el reporte de sesión: #114 con etiqueta equivocada, `tools/check-triage-drift.mjs` ya existente, y las dependencias #115→#114 y #117→#118.
- **L3** — Alcance del renombre: se renombran identificadores y artefactos, no la historia. `tasks/project-base-v0-1.md` conserva su Log literal y el CHANGELOG sus entradas, porque reescribirlos falsificaría el registro. La URL de GitHub se actualiza cuando el repositorio se renombre (decisión humana, T11).
- **L4** — Forma de entrega: los 13 commits de la rama se entregan como un solo PR de `feat/deving-base-v1` hacia `develop`, no hacia `main`. `develop` se crea desde `main` y pasa a ser la rama de integración que el cuestionario ya declara; `main` queda como rama de publicación. Los commits se separan por unidad revisable (renombre, CI, `configure`, modelo de actualización, CLI, cuestionario, documentación, versión) porque cada uno se sostiene solo. El tamaño total supera la rebanada de ~400 líneas: es un renombre mecánico más siete correcciones independientes, y partirlo en PRs encadenados dejaría ramas que no compilan por separado.
- **L5** (verbatim): «El punto 3, ramas y protección está añadido como parte del proyecto también? Es decir, como reglas que se implantarán a la hora de instalar?» · «Cámbiale el nombre a todo por cold-start, dime si está disponible, cambia el nombre al repositorio, carpeta local, todo. Si no puedes con algo dímelo.» · «No entiendo que no puedas mergear a develop por la protección»
- **L6** — Respuesta a L5: la protección de ramas **no** forma parte del paquete. Lo que el paquete entrega es el modelo escrito en `CONTRIBUTING.md` y `docs/knowledge/releases.md` (`{{defaultBranch}}` recibe releases, `{{integrationBranch}}` integra), pero ningún script crea `develop` ni aplica protección. Lo configurado en este repositorio es de este repositorio. El hueco queda anotado como trabajo futuro, no como entrega.
- **L7** — `cold-start` **no** está disponible en npm: el nombre sin scope pertenece a un tercero (`0.0.2`). `@rubensedev/cold-start` responde 404. Decisión: la identidad del proyecto es `cold-start` en todo (repositorio, binario, manifiesto `cold-start.json`, estado `.cold-start/`, documentación) y el nombre publicado es `@rubensedev/cold-start`, porque un nombre ocupado no se puede publicar. El merge del PR #2 sí era posible: la protección exige PR y prohíbe force-push, pero `enforce_admins: false` y cero aprobaciones obligatorias permiten al maintainer mergear. Se mergeó, y la protección sigue intacta.
