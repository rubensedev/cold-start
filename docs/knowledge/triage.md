# Triage

Every issue carries four facts: what kind of work it is, whether it may be started, how much it matters, and who feels it. The first two come from the forms; the last two are set during triage.

## Type

| Label | Use |
| --- | --- |
| `type:bug` | Something behaves wrongly |
| `type:feature` | New behaviour |
| `type:docs` | Documentation only |
| `type:refactor` | No intended behaviour change |
| `type:chore` | Tooling, dependencies, maintenance |
| `type:breaking-change` | Breaks a contract someone already consumes |

## Status

| Label | Meaning |
| --- | --- |
| `status:needs-triage` | Newly opened, awaiting a maintainer |
| `status:in-review` | Under active triage or discussion |
| `status:approved` | Safe to start, and a pull request may reference it |
| `status:blocked` | Waiting on a dependency or a decision |
| `status:done` | Closed: finished or declined |

## Priority

| Label | Meaning |
| --- | --- |
| `priority:P0` | Data loss, a security exposure, or a user who cannot work at all. Reserved: nothing else qualifies. |
| `priority:P1` | Important and time-sensitive; it displaces other planned work. |
| `priority:P2` | Normal work. |
| `priority:P3` | Worth doing eventually; it should never displace P1 or P2. |

## Impact

| Label | Meaning |
| --- | --- |
| `impact:user-facing` | Someone outside the team notices the change |
| `impact:internal` | Only maintainers notice it |

## Size

`size:exception` marks a pull request approved to exceed the review budget. Maintainer-only.

## Choosing priority and impact

The repository ships a priority and impact vocabulary (see the tables above). Those labels **exist** so triage has one shared language; they are **not** stamped onto every new issue.

Whoever opens the issue — a person, or an agent — chooses the `priority:*` and `impact:*` that issue deserves. Forms and the `triage` workflow only ensure `type:*` (from the form) and `status:needs-triage`. A maintainer may change the ranking later. Ranking never authorises work: only `status:approved` does.

During setup, the scaffold asks which priority and impact levels to create, and which level is marked as a common suggestion on its label description (`priority:P2`, `impact:internal`). That suggestion is documentation on the label, not an automatic intake stamp.

## Ranking

When deciding what to do next:

```text
priority:P0  >  priority:P1  >  priority:P2  >  priority:P3
```

Impact breaks ties: `impact:user-facing` before `impact:internal` at the same priority. Within the same priority and impact, the oldest approved issue goes first.

## Two rules that are easy to get wrong

**Priority never authorises work.** Only `status:approved` does. An urgent issue that nobody approved is still not yours to start, and an approved issue that nobody prioritised is still approved.

**Labels are flat strings, so they can contradict each other.** Nothing prevents `priority:P0` and `priority:P3` from coexisting. If a Project field owns the same axis, the field wins and the label is corrected; if labels are the only record, the contradiction is a defect to fix on sight.

The taxonomy is applied with `node tools/apply-labels.mjs`, which is idempotent: running it again corrects drift instead of failing, and it removes the labels GitHub creates by default so that one vocabulary remains.

## Where the status comes from

| Path the issue takes | Who sets the status |
| --- | --- |
| Opened through an issue form | The form: it declares `status:needs-triage` in its own `labels:` |
| Opened with `gh issue create`, from the API, or by an agent | The `triage` workflow marks `status:needs-triage` |
| Closed (merge keyword or by hand) | The `triage` workflow sets `status:done` and clears every other `status:*` |
| Reopened | The `triage` workflow restores `status:needs-triage` and clears `status:done` |
| Anything else that needs triage | `gh issue edit <n> --add-label status:needs-triage` |

`type:`, `priority:` and `impact:` stay on the issue when it closes; only the
status axis moves. The Project board field `Status → Done` is separate from the
`status:done` label: the board reacts to the item being closed; the label is for
issue-list filters.

Nothing sets `status:approved` automatically, and nothing should: approval is the
only thing that authorises work, and a gate that closes itself is not a gate. It
is a maintainer decision, recorded with the priority and the impact at the same
time:

```bash
gh issue edit 42 --add-label status:approved --remove-label status:needs-triage \
  --add-label priority:P1 --add-label impact:user-facing
```

Reopen does **not** restore a previous `status:approved`. Close cleared the open
status, so the issue returns to triage and needs a fresh approval before work
may start again.

To change how intake behaves, edit the `labels:` key in the issue form, or the
`triage` workflow. Both are files in this repository precisely so that intake
policy is reviewable.

## Who may approve, and what the approval has to leave behind

Approval is a decision, not a label. Two people can make it:

- **A maintainer, in the interface.** A label and a comment, as usual.
- **An agent, on an explicit order.** "Approved", "go ahead", "continue", "do
  all the issues" — an order in words is enough to start, and it is not enough
  to prove anything later. So the agent applies the transition *and* records the
  sentence it acted on:

  ```bash
  node tools/approve-issue.mjs 13 14 --instruction "adelante, haz todos los issues" --priority P2
  ```

  The order can be written in any language — "approved", "aprobado",
  "adelante", "go ahead" — because nothing here matches keywords: the agent
  reads the intent, and the tool records the sentence exactly as it was written.

  The tool refuses to run without `--instruction`. That is the whole point: an
  approval nobody can source is indistinguishable from an agent that talked
  itself into starting.

What an order does **not** authorise: approving issues it did not name or imply,
lifting a block, or starting work whose issue is still `status:needs-triage`
because nobody has looked at it. An ambiguous order gets one question, not a
guess.

An agent never approves on its own initiative — not after a merged pull request,
not because the issue looks small, not because its own plan says so. If the
human said nothing, the answer is `status:needs-triage`.
