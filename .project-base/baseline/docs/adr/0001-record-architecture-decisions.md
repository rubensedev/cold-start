# 0001 — Record architecture decisions

## Status

Accepted.

## Context

Decisions get made in conversations, in pull request comments and in the head of whoever was there. Six weeks later the decision survives but the reasoning does not, so the same question is reopened, usually with less information.

## Decision

Every decision that constrains future work is written down as a numbered ADR in `docs/adr/`, in the same change that makes the decision real.

An ADR is small and has four parts:

- **Status** — proposed, accepted, superseded, or rejected.
- **Context** — the forces that made a decision necessary.
- **Decision** — what was decided, in the present tense.
- **Consequences** — what becomes easier, what becomes harder, and what is now impossible.

ADRs are additive. A decision is never rewritten; it is superseded by a later ADR that names it, so the history stays readable and the current state is always the last accepted ADR on the subject.

## Consequences

- Reopening a decision requires reading it first, which is usually enough to settle the question.
- Every accepted ADR is a constraint the implementation must respect, including for anyone who was not in the room.
- The corpus grows and must be navigated: the router owns discovery, not memory.
