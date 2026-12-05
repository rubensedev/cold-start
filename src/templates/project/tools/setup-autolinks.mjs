#!/usr/bin/env node
/**
 * Apply the repository's autolink reference: the key prefix a tracker
 * recognises, mapped to the URL template it expands to. Once the reference
 * exists, `ENG-42` in an issue, a commit message or a pull request becomes a
 * link to `https://tracker.example.com/browse/42`.
 *
 * Idempotent: running it again reports the reference that already holds and
 * changes nothing. `--check` reports only and exits 2 when the reference is
 * missing, which is what a CI job or a fresh pair of eyes wants.
 *
 * Autolink references are a repository setting, not a file: they need a `gh`
 * token with admin on the repository, and no pull request can carry them.
 */
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const AUTOLINK = {
  key_prefix: '{{autolinkPrefix}}'.trim(),
  url_template: '{{autolinkUrl}}'.trim(),
};

// Returns either the parsed options or the exit code that ends the run, so the
// caller decides when the process stops.
function parseArgs(argv, out, err) {
  const options = { owner: null, repo: null, check: false };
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
      out.write(
        'Usage: node tools/setup-autolinks.mjs [--check] [--owner <login>] [--repo <name>]\n' +
          `  key prefix:   ${AUTOLINK.key_prefix || '(none configured)'}\n` +
          `  URL template: ${AUTOLINK.url_template || '(none configured)'}\n` +
          '  --check       report only; exit 2 when the autolink is missing\n',
      );
      return { code: 0 };
    } else {
      err.write(`unknown argument: ${arg}\n`);
      return { code: 2 };
    }
  }
  return { options, code: null };
}

// On Windows the arguments are joined into one command line, so an argument
// carrying a space or a quote would arrive split. The URL template rarely has
// one, but the rule is the same everywhere: quote what needs quoting.
const NEEDS_QUOTING = /[\s"]/;

function windowsSafe(args) {
  if (process.platform !== 'win32') return args;
  return args.map((arg) => (NEEDS_QUOTING.test(String(arg)) ? `"${String(arg).replace(/"/g, '\\"')}"` : arg));
}

// The default backend: run the real `gh`. Everything that talks to GitHub goes
// through this wrapper so `main` can be handed a fake one by a test.
function gh(args) {
  const spawnOptions = { encoding: 'utf8', shell: process.platform === 'win32' };
  const result = spawnSync('gh', windowsSafe(args), spawnOptions);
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
    return 'hint: autolink references need admin on the repository and a token with the repo scope.';
  }
  if (/not logged in|auth/i.test(detail)) {
    return 'hint: run `gh auth login` and check `gh auth status`.';
  }
  return null;
}

// Signalled by throwing: `fail` is reached from the helpers below too, and the
// exit code is the caller's decision, not a second process.exit.
function fail(ctx, message, detail) {
  const hint = permissionHint(String(detail ?? ''));
  ctx.err.write(`${message}${detail ? `: ${detail}` : ''}\n${hint ? `${hint}\n` : ''}`);
  const error = new Error(message);
  error.exitCode = 1;
  throw error;
}

export function main({ argv = process.argv.slice(2), gh: ghBackend = gh, out = process.stdout, err = process.stderr } = {}) {
  const parsed = parseArgs(argv, out, err);
  if (parsed.code !== null) return parsed.code;

  const ctx = { gh: ghBackend, out, err };
  try {
    return run(parsed.options, ctx);
  } catch (error) {
    if (error && typeof error.exitCode === 'number') return error.exitCode;
    throw error;
  }
}

// The repository the answers belong to: named by `--owner`/`--repo`, otherwise
// read from the checkout `gh` is authenticated against.
function resolveRepo(options, ctx) {
  const { gh } = ctx;
  const viewed = gh(['repo', 'view', '--json', 'owner,name']);
  if (!viewed.ok) fail(ctx, 'cannot read the repository', viewed.stderr || viewed.error);
  const { owner, name } = parseJson(viewed.stdout, {});
  const ownerLogin = options.owner ?? owner?.login;
  const repoName = options.repo ?? name;
  if (!ownerLogin) fail(ctx, 'cannot determine the repository owner; pass --owner <login>');
  if (!repoName) fail(ctx, 'cannot determine the repository name; pass --repo <name>');
  return { owner: ownerLogin, name: repoName };
}

function run(options, ctx) {
  const { gh, out } = ctx;

  // No pair, no autolink. Reading GitHub to list references nobody configured
  // would be a request that cannot change the answer.
  if (!AUTOLINK.key_prefix || !AUTOLINK.url_template) {
    out.write('autolinks: no autolink configured; nothing to do\n');
    return 0;
  }

  const repo = resolveRepo(options, ctx);
  const path = `repos/${repo.owner}/${repo.name}/autolinks`;

  const listed = gh(['api', path]);
  if (!listed.ok) fail(ctx, 'cannot list the autolink references', listed.stderr || listed.error);
  const references = parseJson(listed.stdout, []);
  const existing = Array.isArray(references)
    ? references.find((entry) => String(entry?.key_prefix ?? '').toLowerCase() === AUTOLINK.key_prefix.toLowerCase())
    : null;

  if (options.check) {
    if (existing) {
      out.write(`autolink: "${existing.key_prefix}" → ${existing.url_template} exists\n`);
      out.write('autolinks: up to date\n');
      return 0;
    }
    out.write(`pending: autolink "${AUTOLINK.key_prefix}" → ${AUTOLINK.url_template} does not exist\n`);
    out.write('\n1 change(s) pending. Re-run without --check to apply it.\n');
    return 2;
  }

  if (existing) {
    out.write(`autolink: "${existing.key_prefix}" → ${existing.url_template} exists\n`);
    out.write('autolinks: up to date\n');
    return 0;
  }

  const created = gh([
    'api',
    path,
    '-X',
    'POST',
    '-f',
    `key_prefix=${AUTOLINK.key_prefix}`,
    '-f',
    `url_template=${AUTOLINK.url_template}`,
  ]);
  if (!created.ok) fail(ctx, `cannot create the autolink "${AUTOLINK.key_prefix}"`, created.stderr || created.error);

  out.write(`autolink: created "${AUTOLINK.key_prefix}" → ${AUTOLINK.url_template}\n`);
  out.write('autolinks: up to date\n');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
