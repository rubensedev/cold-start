#!/usr/bin/env node
/**
 * Conventional Commits validator. No dependencies, so it runs anywhere Node 20
 * runs, including inside a git hook on a machine with nothing installed.
 */
import { readFileSync } from 'node:fs';

const TYPES = ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert'];
const MAX_SUBJECT = 100;

// A commit that belongs to an issue names it in the subject, so the reference
// survives a squash, a rebase and a copy-paste. `[no-issue]` is the explicit
// way out for the commits that belong to no issue at all.
const REQUIRE_ISSUE = '{{requireIssueReference}}' === 'true';
const ISSUE_REFERENCE = /\(#\d+\)$/;
const NO_ISSUE = /\[no-issue\]$/;

const PATTERN = new RegExp(
  `^(?:${TYPES.join('|')})(?:\\([a-z0-9][a-z0-9._/-]*\\))?!?: [^\\n]+$`,
);

export function validate(message) {
  const problems = [];
  const lines = String(message)
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '' && !line.trim().startsWith('#'));

  if (lines.length === 0) {
    return { ok: false, problems: ['the commit message is empty'] };
  }

  const header = lines[0].trim();

  if (/^Merge\b/.test(header) || /^Revert\b/.test(header) || /^fixup!|^squash!/.test(header)) {
    return { ok: true, problems: [] };
  }

  if (!PATTERN.test(header)) {
    problems.push(
      `"${header}" is not a Conventional Commit: expected "<type>(<scope>): <subject>" with type one of ${TYPES.join(', ')}`,
    );
  }

  const subject = header.includes(': ') ? header.slice(header.indexOf(': ') + 2) : '';
  if (subject) {
    if (subject.length > MAX_SUBJECT) {
      problems.push(`the subject is ${subject.length} characters; the limit is ${MAX_SUBJECT}`);
    }
    // Check the sentence, not the reference appended to it, so a stray period
    // before `(#32)` is caught too.
    const sentence = subject.trim().replace(ISSUE_REFERENCE, '').replace(NO_ISSUE, '').trim();
    if (sentence.endsWith('.')) {
      problems.push('the subject must not end with a period');
    }
    if (REQUIRE_ISSUE && !ISSUE_REFERENCE.test(subject.trim()) && !NO_ISSUE.test(subject.trim())) {
      problems.push(
        'the subject must end with the issue it belongs to, "type(scope): do the thing (#32)", or with [no-issue] when it belongs to none',
      );
    }
    if (/^[A-Z]/.test(subject) && !/^[A-Z]{2,}/.test(subject)) {
      problems.push('the subject should start in lowercase unless it begins with an acronym');
    }
  }

  return { ok: problems.length === 0, problems };
}

function main() {
  const path = process.argv[2];
  if (!path) {
    process.stderr.write('usage: node tools/validate-commit-msg.mjs <path-to-message-file>\n');
    process.exit(2);
  }
  let message;
  try {
    message = readFileSync(path, 'utf8');
  } catch (error) {
    process.stderr.write(`cannot read ${path}: ${error.message}\n`);
    process.exit(2);
  }

  const result = validate(message);
  if (result.ok) process.exit(0);
  for (const problem of result.problems) process.stderr.write(`commit message: ${problem}\n`);
  process.stderr.write('Commit message rejected. See CONTRIBUTING.md for the convention.\n');
  process.exit(1);
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('validate-commit-msg.mjs');
if (invokedDirectly) main();
