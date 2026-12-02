# Cómo se escribe la documentación

## Dónde vive cada tipo de conocimiento

| Tipo de conocimiento | Destino |
| --- | --- |
| Un hecho duradero que merece revisarse en un diff | Un documento bajo `docs/`, registrado en el enrutador |
| Por qué se tomó una decisión | Un ADR bajo `docs/adr/` |
| Continuidad para la siguiente sesión | Quien sea dueño del registro de trabajo, no este corpus |
| Un procedimiento que alguien debe seguir | Un documento bajo `docs/knowledge/`, enlazado desde el enrutador |
| Cualquier cosa derivable del código | Generada, nunca escrita a mano |

## Añadir un documento

1. Crea el archivo bajo `docs/knowledge/` o `docs/adr/`.
2. Añade una fila al enrutador en el mismo cambio. Un documento que nadie enlaza es invisible, y `node tools/check-docs.mjs` falla por él.
3. Un solo propietario por pregunta. Si dos documentos responden a lo mismo, uno de los dos es un duplicado.

## Lo que este proyecto comprueba mecánicamente

```bash
node tools/check-docs.mjs
```

- Todo documento está registrado en el enrutador.
- Todo enlace relativo resuelve.
- El enrutador existe.

Eso es el suelo, no el techo. Un documento registrado que contradice al código sigue siendo un defecto, y ningún verificador lo encuentra por ti.
