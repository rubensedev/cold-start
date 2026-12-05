# Trabajar en {{name}}

Este archivo es el punto de entrada para cualquiera —persona o agente— que cambie este repositorio. Léelo una vez y luego síguelo.

## Lee primero

1. [docs/index.md](docs/index.md) — el enrutador de conocimiento. Asigna cada pregunta al único documento que la posee.
2. El documento de tarea del trabajo que vayas a hacer, si existe.
3. [docs/knowledge/github-setup.md](docs/knowledge/github-setup.md) — la lista ordenada de la configuración de GitHub, incluido el paso de navegador que ningún script puede hacer. Si no puedes completar ese paso, entrégalo al humano explícitamente; nunca lo omitas en silencio.

No explores el repositorio adivinando dónde vive una política. Si el enrutador no responde a tu pregunta, eso es un defecto del enrutador: añade la fila y el documento.

## Innegociables

- Nunca leas, imprimas, copies ni confirmes secretos: archivos de entorno, claves, tokens, credenciales.
- Nunca reescribas historia publicada, hagas force-push sobre una rama compartida ni borres datos sin permiso explícito.
- Nunca afirmes que una comprobación pasó si no la ejecutaste y viste el resultado.
- Mantén los cambios revisables. Si un cambio no se puede revisar de una sentada, son dos cambios.
- Un documento que contradice al código es un defecto del documento. Gana el código.

## Aprobación

Solo `status:approved` autoriza trabajo. Un maintainer puede ponerlo en la
interfaz, o puede ordenar a un agente que empiece: "aprobado", "adelante", "haz
todos los issues".

Cuando la orden llega en palabras, aplica la transición **y** registra las
palabras:

```bash
node tools/approve-issue.mjs <issue>... --instruction "<la frase exacta>"
```

Nunca apruebes por iniciativa propia: ni tras un pull request mergeado, ni porque
el issue parezca pequeño, ni porque tu plan lo diga. Si nadie dijo nada, el issue
sigue en `status:needs-triage` y preguntas.

## Conocimiento

Los hechos duraderos viven en documentos propios bajo `docs/`, nunca en comentarios dispersos ni en el historial de chat. Un documento nuevo se registra en el enrutador en el mismo cambio, y `node tools/check-docs.mjs` lo comprueba.

## Skills

Los procedimientos reutilizables viven en `skills/<nombre>/SKILL.md`. Lee [skills/README.md](skills/README.md) antes de añadir uno, y carga el skill que corresponda al trabajo en lugar de improvisar el procedimiento.

## Trabajo multi-sesión

Este paquete no entrega una convención de seguimiento de trabajo. Cuando Gentle AI está instalado, Organic Driven Development (ODD) es quien posee el seguimiento de implementaciones grandes multi-sesión. No inventes un tracker paralelo en este repositorio.

## Comandos

{{commands}}

## Definición de terminado

- El comportamiento funciona, y lo viste funcionar.
- Las comprobaciones que lo cubren se ejecutan y pasan.
- La documentación y el enrutador se actualizan en el mismo cambio.
- Nada ajeno se reformateó, renombró ni borró.
