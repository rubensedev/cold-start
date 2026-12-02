# Skills

A skill is a procedure written for a reader that cannot see the whole repository at once. It is loaded when the work matches its trigger, not read for pleasure.

## Shape

```text
skills/
  <name>/
    SKILL.md
    references/     # optional, loaded only when the skill says so
```

`SKILL.md` starts with frontmatter:

```text
---
name: <name>
description: "<Trigger: when to load this skill>. <What it does, in one line>."
---
```

The `description` is the contract. It must name the trigger explicitly, because that line is all a reader sees before deciding whether to load the file.

## Rules

- One skill, one procedure. If the body has two procedures, it is two skills.
- The body is instructions, not background reading. Concepts that belong to the project go in `docs/`.
- Put long reference material in `references/` and load it only when the procedure says so.
- A skill that contradicts `docs/` is a defect. The document wins unless the skill explains why.
- When a skill stops being true, delete it. A stale procedure is worse than none.
