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

## Priority

| Label | Meaning |
| --- | --- |
| `priority:P0` | Data loss, a security exposure, or a user who cannot work at all. Reserved: nothing else qualifies. |
| `priority:P1` | Important and time-sensitive; it displaces other planned work. |
| `priority:P2` | Normal work. This is the default for anything approved. |
| `priority:P3` | Worth doing eventually; it should never displace P1 or P2. |

## Impact

| Label | Meaning |
| --- | --- |
| `impact:user-facing` | Someone outside the team notices the change |
| `impact:internal` | Only maintainers notice it |

## Size

`size:exception` marks a pull request approved to exceed the review budget. Maintainer-only.

## Ranking

When deciding what to do next:

```text
priority:P0  >  priority:P1  >  priority:P2  >  priority:P3
```

Impact breaks ties: `impact:user-facing` before `impact:internal` at the same priority. Within the same priority and impact, the oldest approved issue goes first.

## Two rules that are easy to get wrong

**Priority never authorises work.** Only `status:approved` does. An urgent issue that nobody approved is still not yours to start, and an approved issue that nobody prioritised is still approved.

**Labels are flat strings, so they can contradict each other.** Nothing prevents `priority:P1` and `priority:P3` from coexisting. If a Project field owns the same axis, the field wins and the label is corrected; if labels are the only record, the contradiction is a defect to fix on sight.

The taxonomy is applied with `node tools/apply-labels.mjs`, which is idempotent: running it again corrects drift instead of failing.

## Where the status comes from

| Path the issue takes | Who sets `status:needs-triage` |
| --- | --- |
| Opened through an issue form | The form: it declares its own `labels:` |
| Opened with `gh issue create`, from the API, or by an agent | The `triage` workflow, which marks every new issue |
| Anything else | `gh issue edit <n> --add-label status:needs-triage` |

Nothing sets `status:approved` automatically, and nothing should: approval is the
only thing that authorises work, and a gate that closes itself is not a gate. It
is a maintainer decision, recorded with the priority and the impact at the same
time:

```bash
gh issue edit 42 --add-label status:approved --remove-label status:needs-triage \
  --add-label priority:P2 --add-label impact:internal
```

To change how intake behaves, edit the `labels:` key in the issue form, or the
`triage` workflow. Both are files in this repository precisely so that intake
policy is reviewable.
