# Knowledge router

Read this before searching anything else. Every question has exactly one owning document: follow the row, do not guess.

## Question to owner

| Question | Owner |
| --- | --- |
| What is this project? | [README.md](../README.md) |
| How do I write or register a document? | [writing-docs.md](knowledge/writing-docs.md) |
| Why was decision X taken? | [0001-record-architecture-decisions.md](adr/0001-record-architecture-decisions.md) |
| May I, or must I? (issues, branches, commits, pull requests) | [CONTRIBUTING.md](../CONTRIBUTING.md) |
| How do I triage, and what does priority mean? | [triage.md](knowledge/triage.md) |
| How is the GitHub Project set up? | [github-project.md](knowledge/github-project.md) |
| How do I finish the GitHub setup by hand, in order? | [github-setup.md](knowledge/github-setup.md) |
| Which branches exist, and how are they protected? | [branches.md](knowledge/branches.md) |
| How is a release cut? | [releases.md](knowledge/releases.md) |
| Where does an agent start? | [AGENTS.md](../AGENTS.md) |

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
