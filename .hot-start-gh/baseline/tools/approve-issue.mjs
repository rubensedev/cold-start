#!/usr/bin/env node
/**
 * Approve issues on an explicit instruction, and record the instruction.
 *
 * A maintainer may approve directly in the interface. When the approval comes
 * through an agent, the order is a sentence — "approved", "go ahead", "do all
 * the issues" — and a sentence is not evidence. This tool turns the sentence
 * into the label transition plus a comment quoting it verbatim, so the record
 * answers "who decided this, and in what words?" months later.
 *
 * `--instruction` is required on purpose: an approval nobody can source is the
 * thing this exists to prevent.
 *
 * Idempotent: an issue already approved is reported and left alone.
 * `--check` reports and exits 2 when something is pending.
 *
 * Requires `gh` with the `repo` scope.
 */
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const APPROVED = 'status:approved';
const NEEDS_TRIAGE = 'status:needs-triage';
const PRIORITIES = ['P0', 'P1', 'P2', 'P3'];
const IMPACTS = ['user-facing', 'internal'];

const NEEDS_QUOTING = /[\s"]/;

function windowsSafe(args) {
  if (process.platform !== 'win32') return args;
  return args.map((arg) => (NEEDS_QUOTING.test(String(arg)) ? `"${String(arg).replace(/"/g, '\\"')}"` : arg));
}

// The default backend: run the real `gh`. Everything that talks to GitHub goes
// through this wrapper so `main` can be handed a fake one by a test.
function gh(args) {
  const result = spawnSync('gh', windowsSafe(args), { encoding: 'utf8', shell: process.platform === 'win32' });
  const stdout = (result.stdout || '').trim();
  const stderr = (result.stderr || '').trim();
  return { ok: !result.error && result.status === 0, stdout, stderr, error: result.error };
}

function parseJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function usage() {
  return (
    'Usage: node tools/approve-issue.mjs <issue> [<issue>...] --instruction "<the exact words>"\n' +
    '  --instruction "<text>"   the order that authorises the approval (required)\n' +
    '  --priority <P0|P1|P2|P3> priority label to apply as well\n' +
    '  --impact <user-facing|internal>\n' +
    '  --check                  report only; exit 2 when something is pending\n'
  );
}

function parseArgs(argv, out, err) {
  const options = { issues: [], instruction: null, priority: null, impact: null, check: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--instruction') {
      options.instruction = argv[(index += 1)];
    } else if (arg.startsWith('--instruction=')) {
      options.instruction = arg.slice('--instruction='.length);
    } else if (arg === '--priority') {
      options.priority = argv[(index += 1)];
    } else if (arg.startsWith('--priority=')) {
      options.priority = arg.slice('--priority='.length);
    } else if (arg === '--impact') {
      options.impact = argv[(index += 1)];
    } else if (arg.startsWith('--impact=')) {
      options.impact = arg.slice('--impact='.length);
    } else if (arg === '--check') {
      options.check = true;
    } else if (arg === '--help' || arg === '-h') {
      out.write(usage());
      return { code: 0 };
    } else if (/^\d+$/.test(arg)) {
      options.issues.push(arg);
    } else {
      err.write(`unknown argument: ${arg}\n\n${usage()}`);
      return { code: 2 };
    }
  }

  if (!options.instruction || !options.instruction.trim()) {
    err.write(
      'refusing to approve without --instruction.\n' +
        'An approval has to quote the order that authorised it, or nobody can tell later\n' +
        'whether it came from a maintainer or from the agent that wanted to start.\n\n' +
        usage(),
    );
    return { code: 2 };
  }
  if (options.issues.length === 0) {
    err.write(`no issue numbers given\n\n${usage()}`);
    return { code: 2 };
  }
  if (options.priority && !PRIORITIES.includes(options.priority)) {
    err.write(`--priority must be one of ${PRIORITIES.join(', ')}\n`);
    return { code: 2 };
  }
  if (options.impact && !IMPACTS.includes(options.impact)) {
    err.write(`--impact must be one of ${IMPACTS.join(', ')}\n`);
    return { code: 2 };
  }
  return { options, code: null };
}

export function main({ argv = process.argv.slice(2), gh: ghBackend = gh, out = process.stdout, err = process.stderr } = {}) {
  const parsed = parseArgs(argv, out, err);
  if (parsed.code !== null) return parsed.code;
  const options = parsed.options;
  const pending = [];
  let failures = 0;

  for (const issue of options.issues) {
    const view = ghBackend(['issue', 'view', issue, '--json', 'number,state,title,labels']);
    if (!view.ok) {
      err.write(`cannot read issue #${issue}: ${view.stderr || view.error}\n`);
      failures += 1;
      continue;
    }
    const data = parseJson(view.stdout, {});
    const labels = (data.labels ?? []).map((label) => label.name);

    if (data.state !== 'OPEN') {
      out.write(`issue #${issue}: ${data.state}, left alone\n`);
      continue;
    }
    if (labels.includes(APPROVED)) {
      out.write(`issue #${issue}: already approved, left alone\n`);
      continue;
    }

    pending.push(`issue #${issue} would be approved`);
    if (options.check) continue;

    const add = [APPROVED];
    if (options.priority) add.push(`priority:${options.priority}`);
    if (options.impact) add.push(`impact:${options.impact}`);

    // One status at a time: approving clears every other status label, not only
    // `needs-triage`. Leaving one behind puts the issue in two states at once,
    // and no reader can tell which one is current.
    const otherStatuses = labels.filter((name) => name.startsWith('status:') && name !== APPROVED);

    const edit = ghBackend([
      'issue',
      'edit',
      issue,
      '--add-label',
      add.join(','),
      ...(otherStatuses.length > 0 ? ['--remove-label', otherStatuses.join(',')] : []),
    ]);
    if (!edit.ok) {
      err.write(`cannot approve #${issue}: ${edit.stderr || edit.error}\n`);
      failures += 1;
      continue;
    }

    // The comment is the half that survives: labels say what the state is, the
    // comment says who decided it and in what words.
    const comment = [
      `Approved on instruction: «${options.instruction.trim()}»`,
      '',
      options.priority || options.impact
        ? `Labels applied: ${add.join(', ')}`
        : `Label applied: ${add.join(', ')}`,
    ].join('\n');
    const commented = ghBackend(['issue', 'comment', issue, '--body', comment]);
    if (!commented.ok) {
      err.write(`approved #${issue}, but could not record the instruction: ${commented.stderr}\n`);
      failures += 1;
      continue;
    }

    out.write(`issue #${issue}: approved and recorded\n`);
  }

  if (options.check) {
    if (pending.length === 0) {
      out.write('approvals: nothing pending\n');
      return failures === 0 ? 0 : 1;
    }
    for (const item of pending) out.write(`pending: ${item}\n`);
    out.write(`\n${pending.length} approval(s) pending. Re-run without --check to apply them.\n`);
    return 2;
  }

  return failures === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
