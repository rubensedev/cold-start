#!/usr/bin/env node
/**
 * Apply the branching model to a GitHub repository:
 *
 *   - the integration branch exists (created from the default branch if absent)
 *   - both long-lived branches require a pull request, refuse force-push and
 *     refuse deletion
 *   - a merged pull request deletes its own branch (`delete_branch_on_merge`)
 *
 * Remote branches are GitHub's job. The local copies cannot be deleted from
 * here; the `post-merge` hook prunes the ones already merged.
 *
 * Idempotent: running it again reports what already holds and changes nothing.
 * `--check` reports without writing and exits 2 when something is pending,
 * which is what a CI job wants.
 *
 * Requires a `gh` token with the `repo` scope and admin on the repository.
 */
import { spawnSync } from 'node:child_process';

const DEFAULT_BRANCH = '{{defaultBranch}}';
const INTEGRATION_BRANCH = '{{integrationBranch}}'.trim() || DEFAULT_BRANCH;

const PROTECTION = {
  required_status_checks: null,
  enforce_admins: false,
  required_pull_request_reviews: {
    required_approving_review_count: 0,
    dismiss_stale_reviews: false,
  },
  restrictions: null,
  allow_force_pushes: false,
  allow_deletions: false,
};

function parseArgs(argv) {
  const options = { check: false, owner: null, repo: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--check') {
      options.check = true;
    } else if (arg === '--owner') {
      options.owner = argv[(index += 1)];
    } else if (arg.startsWith('--owner=')) {
      options.owner = arg.slice('--owner='.length);
    } else if (arg === '--repo') {
      options.repo = argv[(index += 1)];
    } else if (arg.startsWith('--repo=')) {
      options.repo = arg.slice('--repo='.length);
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        'Usage: node tools/setup-branches.mjs [--check] [--owner <login>] [--repo <name>]\n' +
          `  default branch:     ${DEFAULT_BRANCH}\n` +
          `  integration branch: ${INTEGRATION_BRANCH}\n`,
      );
      process.exit(0);
    } else {
      process.stderr.write(`unknown argument: ${arg}\n`);
      process.exit(2);
    }
  }
  return options;
}

// On Windows the arguments are joined into one command line, so an argument
// carrying a space — a label description, a project title — arrives as several
// arguments and `gh` answers with its usage text instead of doing the work.
const NEEDS_QUOTING = /[\s"]/;

function windowsSafe(args) {
  if (process.platform !== 'win32') return args;
  return args.map((arg) => (NEEDS_QUOTING.test(String(arg)) ? `"${String(arg).replace(/"/g, '\\"')}"` : arg));
}

function gh(args, body = null) {
  const options = { encoding: 'utf8', shell: process.platform === 'win32' };
  if (body !== null) options.input = JSON.stringify(body);
  const result = spawnSync('gh', windowsSafe(args), options);
  const stdout = (result.stdout || '').trim();
  const stderr = (result.stderr || '').trim();
  return { ok: !result.error && result.status === 0, code: result.status, stdout, stderr, error: result.error };
}

function parseJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function permissionHint(detail) {
  if (/403|forbidden|admin/i.test(detail)) {
    return 'hint: branch protection needs admin on the repository and a token with the repo scope.';
  }
  if (/scope|not logged in|auth/i.test(detail)) {
    return 'hint: run `gh auth login` and check `gh auth status`.';
  }
  return null;
}

function fail(message, detail) {
  const hint = permissionHint(String(detail ?? ''));
  process.stderr.write(`${message}${detail ? `: ${detail}` : ''}\n${hint ? `${hint}\n` : ''}`);
  process.exit(1);
}

function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const pending = [];

  const view = gh(['repo', 'view', '--json', 'owner,name,defaultBranchRef']);
  if (!view.ok) fail('cannot read the repository', view.stderr || view.error);
  const info = parseJson(view.stdout, {});
  const owner = options.owner ?? info.owner?.login;
  const name = options.repo ?? info.name;
  if (!owner || !name) fail('cannot determine the repository; pass --owner <login> --repo <name>');

  const repoPath = `repos/${owner}/${name}`;
  const defaultBranch = info.defaultBranchRef?.name || DEFAULT_BRANCH;
  const branches = [...new Set([defaultBranch, INTEGRATION_BRANCH])];

  process.stdout.write(`repository: ${owner}/${name}\n`);

  // 1. The integration branch has to exist before it can be protected.
  if (branches.includes(INTEGRATION_BRANCH)) {
    const existing = gh(['api', `${repoPath}/branches/${INTEGRATION_BRANCH}`]);
    if (existing.ok) {
      process.stdout.write(`branch: ${INTEGRATION_BRANCH} exists\n`);
    } else {
      pending.push(`branch ${INTEGRATION_BRANCH} is missing`);
      if (!options.check) {
        const base = gh(['api', `${repoPath}/git/ref/heads/${defaultBranch}`]);
        if (!base.ok) fail(`cannot read ${defaultBranch}`, base.stderr || base.error);
        const sha = parseJson(base.stdout, {}).object?.sha;
        if (!sha) fail(`cannot determine the head of ${defaultBranch}`);
        const created = gh(['api', '-X', 'POST', `${repoPath}/git/refs`], {
          ref: `refs/heads/${INTEGRATION_BRANCH}`,
          sha,
        });
        if (!created.ok) fail(`cannot create ${INTEGRATION_BRANCH}`, created.stderr || created.error);
        process.stdout.write(`branch: created ${INTEGRATION_BRANCH} from ${defaultBranch}\n`);
      }
    }
  }

  // 2. A merged pull request should delete its own remote branch.
  const merging = gh(['api', repoPath, '--jq', '.delete_branch_on_merge']);
  if (merging.ok && merging.stdout === 'true') {
    process.stdout.write('merged pulls: branch deletion already enabled\n');
  } else {
    pending.push('merged pull requests keep their branch');
    if (!options.check) {
      const patched = gh(['api', '-X', 'PATCH', repoPath, '-F', 'delete_branch_on_merge=true']);
      if (!patched.ok) fail('cannot enable branch deletion on merge', patched.stderr || patched.error);
      process.stdout.write('merged pulls: branch deleted on merge\n');
    }
  }

  // 3. Protection on both long-lived branches.
  for (const branch of branches) {
    const current = gh(['api', `${repoPath}/branches/${branch}/protection`]);
    const settings = current.ok ? parseJson(current.stdout, {}) : null;
    const satisfied =
      settings !== null &&
      settings.allow_force_pushes?.enabled === false &&
      settings.allow_deletions?.enabled === false &&
      Boolean(settings.required_pull_request_reviews);

    if (satisfied) {
      process.stdout.write(`protection: ${branch} already protected\n`);
      continue;
    }

    pending.push(`protection on ${branch} differs or is missing`);
    if (options.check) continue;

    const applied = gh(['api', '-X', 'PUT', `${repoPath}/branches/${branch}/protection`], PROTECTION);
    if (!applied.ok) fail(`cannot protect ${branch}`, applied.stderr || applied.error);
    process.stdout.write(`protection: ${branch} requires a pull request, forbids force-push and deletion\n`);
  }

  if (options.check) {
    if (pending.length === 0) {
      process.stdout.write('branches: up to date\n');
      return 0;
    }
    for (const item of pending) process.stdout.write(`pending: ${item}\n`);
    process.stdout.write(`\n${pending.length} change(s) pending. Re-run without --check to apply them.\n`);
    return 2;
  }

  process.stdout.write('branches: setup complete\n');
  return 0;
}

process.exit(main());
