# 0001 — Registrar las decisiones de arquitectura

## Estado

Aceptado.

## Contexto

Las decisiones se toman en conversaciones, en comentarios de pull request y en la cabeza de quien estaba presente. Seis semanas después la decisión sobrevive pero el razonamiento no, así que la misma pregunta se reabre, normalmente con menos información.

## Decisión

Toda decisión que condicione trabajo futuro se escribe como un ADR numerado en `docs/adr/`, en el mismo cambio que hace real la decisión.

Un ADR es corto y tiene cuatro partes:

- **Estado** — propuesto, aceptado, reemplazado o rechazado.
- **Contexto** — las fuerzas que hicieron necesaria una decisión.
- **Decisión** — qué se decidió, en presente.
- **Consecuencias** — qué se vuelve más fácil, qué se vuelve más difícil y qué queda imposible.

Los ADR son aditivos. Una decisión no se reescribe: la reemplaza un ADR posterior que la nombra, de modo que la historia sigue siendo legible y el estado actual es siempre el último ADR aceptado sobre la materia.

## Consecuencias

- Reabrir una decisión exige leerla primero, lo que casi siempre basta para zanjarla.
- Todo ADR aceptado es una restricción que la implementación debe respetar, también para quien no estaba en la sala.
- El corpus crece y hay que navegarlo: el descubrimiento lo posee el enrutador, no la memoria.
