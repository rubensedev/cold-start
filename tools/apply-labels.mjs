#!/usr/bin/env node
/**
 * Apply the label taxonomy to a GitHub repository.
 *
 * Idempotent by construction: `gh label create --force` updates an existing
 * label instead of failing, so running this after editing the table below is
 * the whole maintenance procedure.
 */
import { spawnSync } from 'node:child_process';

const LABELS = [
  { name: 'type:bug', color: 'd73a4a', description: 'Something behaves wrongly' },
  { name: 'type:feature', color: 'a2eeef', description: 'New behaviour' },
  { name: 'type:docs', color: '0075ca', description: 'Documentation only' },
  { name: 'type:refactor', color: 'c5def5', description: 'No intended behaviour change' },
  { name: 'type:chore', color: 'fef2c0', description: 'Tooling, dependencies, maintenance' },
  { name: 'type:breaking-change', color: 'b60205', description: 'Breaks a contract already consumed' },
  { name: 'status:needs-triage', color: 'fbca04', description: 'Awaiting triage' },
  { name: 'status:in-review', color: '0052cc', description: 'Under active triage or discussion' },
  { name: 'status:approved', color: '0e8a16', description: 'Approved: a pull request may reference it' },
  { name: 'status:blocked', color: 'd93f0b', description: 'Waiting on a dependency or a decision' },
  { name: 'priority:P0', color: 'b60205', description: 'Data loss, security exposure, or a blocked user' },
  { name: 'priority:P1', color: 'd93f0b', description: 'Important and time-sensitive' },
  { name: 'priority:P2', color: 'fbca04', description: 'Normal work; the default for approved issues' },
  { name: 'priority:P3', color: 'c2e0c6', description: 'Worth doing eventually; never displaces P1 or P2' },
  { name: 'impact:user-facing', color: '5319e7', description: 'Someone outside the team notices' },
  { name: 'impact:internal', color: 'bfd4f2', description: 'Only maintainers notice' },
  { name: 'size:exception', color: 'e99695', description: 'Approved to exceed the review budget (maintainer only)' },
];

// On Windows the arguments are joined into one command line, so an argument
// carrying a space — a label description, a project title — arrives as several
// arguments and `gh` answers with its usage text instead of doing the work.
const NEEDS_QUOTING = /[\s"]/;

function windowsSafe(args) {
  if (process.platform !== 'win32') return args;
  return args.map((arg) => (NEEDS_QUOTING.test(String(arg)) ? `"${String(arg).replace(/"/g, '\\"')}"` : arg));
}

function parseArgs(argv) {
  const options = { repo: null, dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--repo') {
      options.repo = argv[index + 1];
      index += 1;
    } else if (arg.startsWith('--repo=')) {
      options.repo = arg.slice('--repo='.length);
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write('Usage: node tools/apply-labels.mjs [--repo owner/name] [--dry-run]\n');
      process.exit(0);
    } else {
      process.stderr.write(`unknown argument: ${arg}\n`);
      process.exit(2);
    }
  }
  return options;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const baseArgs = ['label', 'create'];
  if (options.repo) baseArgs.push('--repo', options.repo);

  let applied = 0;
  const failures = [];

  for (const label of LABELS) {
    const args = [...baseArgs, label.name, '--color', label.color, '--description', label.description, '--force'];
    if (options.dryRun) {
      process.stdout.write(`would apply: ${label.name}\n`);
      continue;
    }
    const result = spawnSync('gh', windowsSafe(args), { encoding: 'utf8', shell: process.platform === 'win32' });
    if (result.error || result.status !== 0) {
      const detail = (result.stderr || result.stdout || String(result.error || '')).trim();
      failures.push({ name: label.name, detail });
      process.stderr.write(`failed: ${label.name} — ${detail}\n`);
    } else {
      applied += 1;
      process.stdout.write(`applied: ${label.name}\n`);
    }
  }

  if (options.dryRun) {
    process.stdout.write(`dry run: ${LABELS.length} label(s) would be applied\n`);
    return;
  }

  process.stdout.write(`labels: ${applied} applied, ${failures.length} failed\n`);
  if (failures.length > 0) {
    if (failures.some((failure) => /auth|scope|not found/i.test(failure.detail))) {
      process.stderr.write('hint: check that `gh auth status` succeeds and that the token can administer this repository\n');
    }
    process.exit(1);
  }
}

main();
