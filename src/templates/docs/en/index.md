# Knowledge router

Read this before searching anything else. Every question has exactly one owning document: follow the row, do not guess.

## Question to owner

| Question | Owner |
| --- | --- |
{{tableRows}}

## Lookup rules

1. Start here, never in the source tree.
2. Read the named section, not the whole document.
3. If no row answers your question, the question is new: add a row and the document that answers it, in the same change.
4. Never trust a document over the code. If they disagree, the code is right and the document is a defect you fix immediately.

## Precedence

When two sources disagree, the higher one wins:

```
code  >  generated documents  >  owned documents  >  task logs  >  memory
```
