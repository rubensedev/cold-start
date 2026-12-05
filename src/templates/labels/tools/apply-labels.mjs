#!/usr/bin/env node
/**
 * Apply the label taxonomy to a GitHub repository.
 *
 * Idempotent by construction: `gh label create --force` updates an existing
 * label instead of failing, and deleting a label that is already gone counts
 * as success, so running this after editing the table below is the whole
 * maintenance procedure.
 */
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Answered in the questionnaire. The order is the order they rank in: the
// first priority is the most urgent, the first impact is the one that wins a
// tie.
const PRIORITY_LEVELS = {{priorityLevelsJson}};
const IMPACT_LEVELS = {{impactLevelsJson}};
const DEFAULT_PRIORITY = '{{defaultPriority}}';
const DEFAULT_IMPACT = '{{defaultImpact}}';

// What each level means is documentation, so a level that was configured but
// not described here falls back to saying so instead of inventing a meaning.
const PRIORITY_MEANINGS = {
  P0: 'Data loss, security exposure, or a blocked user',
  P1: 'Important and time-sensitive',
  P2: 'Normal work',
  P3: 'Worth doing eventually; never displaces P1 or P2',
};

const IMPACT_MEANINGS = {
  'user-facing': 'Someone outside the team notices',
  internal: 'Only maintainers notice',
};

// A palette, not a per-level decision: a longer or shorter list of levels still
// gets one colour each.
const PRIORITY_COLORS = ['b60205', 'd93f0b', 'fbca04', 'c2e0c6'];
const IMPACT_COLORS = ['5319e7', 'bfd4f2'];

const UNDESCRIBED = 'Configured for this repository';

/**
 * One label per level. The configured default says so on its own label, so the
 * intake value is readable in the issue list instead of inferred from a form.
 */
function levelLabels(axis, levels, meanings, colors, isDefault) {
  return levels.map((level, index) => {
    const meaning = meanings[level] ?? UNDESCRIBED;
    return {
      name: `${axis}:${level}`,
      color: colors[index % colors.length],
      description: isDefault(level) ? `${meaning} — the default for a new issue` : meaning,
    };
  });
}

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
  { name: 'status:done', color: '6a737d', description: 'Closed: finished or declined' },
  ...levelLabels('priority', PRIORITY_LEVELS, PRIORITY_MEANINGS, PRIORITY_COLORS, (level) => level === DEFAULT_PRIORITY),
  ...levelLabels('impact', IMPACT_LEVELS, IMPACT_MEANINGS, IMPACT_COLORS, (level) => level === DEFAULT_IMPACT),
  { name: 'size:exception', color: 'e99695', description: 'Approved to exceed the review budget (maintainer only)' },
];

// GitHub creates these in every new repository. They duplicate the taxonomy
// above under different names, so a triager sees two vocabularies for one
// question. Deleting them leaves exactly one.
const DEFAULT_LABELS = [
  'bug',
  'documentation',
  'duplicate',
  'enhancement',
  'good first issue',
  'help wanted',
  'invalid',
  'question',
  'wontfix',
];

// A label that is not there is already in the state this wants: success.
const NOT_FOUND = /not found|HTTP 404/i;

// On Windows the arguments are joined into one command line, so an argument
// carrying a space — a label description, a project title — arrives as several
// arguments and `gh` answers with its usage text instead of doing the work.
const NEEDS_QUOTING = /[\s"]/;

function windowsSafe(args) {
  if (process.platform !== 'win32') return args;
  return args.map((arg) => (NEEDS_QUOTING.test(String(arg)) ? `"${String(arg).replace(/"/g, '\\"')}"` : arg));
}

// The default backend: run the real `gh`. Everything that talks to GitHub goes
// through this wrapper so `main` can be handed a fake one by a test.
function gh(args) {
  const result = spawnSync('gh', windowsSafe(args), { encoding: 'utf8', shell: process.platform === 'win32' });
  return {
    ok: !result.error && result.status === 0,
    code: result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    error: result.error,
  };
}

// Returns either the parsed options or the exit code that ends the run, so the
// caller decides when the process stops.
function parseArgs(argv, out, err) {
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
      out.write('Usage: node tools/apply-labels.mjs [--repo owner/name] [--dry-run]\n');
      return { code: 0 };
    } else {
      err.write(`unknown argument: ${arg}\n`);
      return { code: 2 };
    }
  }
  return { options, code: null };
}

function detailOf(result) {
  return (result.stderr || result.stdout || String(result.error || '')).trim();
}

export function main({ argv = process.argv.slice(2), gh: ghBackend = gh, out = process.stdout, err = process.stderr } = {}) {
  const parsed = parseArgs(argv, out, err);
  if (parsed.code !== null) return parsed.code;
  const options = parsed.options;

  const baseArgs = ['label', 'create'];
  if (options.repo) baseArgs.push('--repo', options.repo);

  const deleteArgs = (name) => {
    const args = ['label', 'delete', name];
    if (options.repo) args.push('--repo', options.repo);
    // `gh label delete` prompts unless it is told not to, and a maintenance
    // command that stops to ask cannot run unattended.
    args.push('--yes');
    return args;
  };

  let applied = 0;
  let removed = 0;
  let absent = 0;
  const createFailures = [];
  const deleteFailures = [];

  for (const label of LABELS) {
    const args = [...baseArgs, label.name, '--color', label.color, '--description', label.description, '--force'];
    if (options.dryRun) {
      out.write(`would apply: ${label.name}\n`);
      continue;
    }
    const result = ghBackend(args);
    if (!result.ok) {
      const detail = detailOf(result);
      createFailures.push({ name: label.name, detail });
      err.write(`failed: ${label.name} — ${detail}\n`);
    } else {
      applied += 1;
      out.write(`applied: ${label.name}\n`);
    }
  }

  if (options.dryRun) {
    for (const name of DEFAULT_LABELS) out.write(`would remove: ${name}\n`);
    out.write(
      `dry run: ${LABELS.length} label(s) would be applied, ${DEFAULT_LABELS.length} built-in label(s) would be removed\n`,
    );
    return 0;
  }

  for (const name of DEFAULT_LABELS) {
    const result = ghBackend(deleteArgs(name));
    if (result.ok) {
      removed += 1;
      out.write(`removed: ${name}\n`);
      continue;
    }
    const detail = detailOf(result);
    if (NOT_FOUND.test(detail)) {
      absent += 1;
      out.write(`absent: ${name}\n`);
      continue;
    }
    deleteFailures.push({ name, detail });
    err.write(`failed: ${name} — ${detail}\n`);
  }

  out.write(`labels: ${applied} applied, ${createFailures.length} failed\n`);
  out.write(`built-in labels: ${removed} removed, ${absent} already absent, ${deleteFailures.length} failed\n`);

  const failures = [...createFailures, ...deleteFailures];
  if (failures.length > 0) {
    if (failures.some((failure) => /auth|scope|forbidden|not found/i.test(failure.detail))) {
      err.write('hint: check that `gh auth status` succeeds and that the token can administer this repository\n');
    }
    return 1;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
