# Writing documentation

## Where knowledge belongs

| Kind of knowledge | Destination |
| --- | --- |
| A durable fact worth reviewing in a diff | A document under `docs/`, registered in the router |
| Why a decision was taken | An ADR under `docs/adr/` |
| Continuity for the next session | Whoever owns the work log, not this corpus |
| A procedure someone must follow | A document under `docs/knowledge/`, linked from the router |
| Anything derivable from code | Generated, never written by hand |

## Adding a document

1. Create the file under `docs/knowledge/` or `docs/adr/`.
2. Add a row to the router in the same change. A document nobody links to is invisible, and `node tools/check-docs.mjs` fails on it.
3. Keep one owner per question. If two documents answer the same question, one of them is a duplicate.

## The rules this project enforces mechanically

```bash
node tools/check-docs.mjs
```

- Every document is registered in the router.
- Every relative link resolves.
- The router exists.

That is the floor, not the ceiling. A registered document that contradicts the code is still a defect, and no checker can find it for you.
