#!/usr/bin/env node
/**
 * Set up the triage board: a GitHub Project with the two single-select fields
 * that labels cannot enforce, linked to this repository, and optionally
 * populated with the issues that are already open.
 *
 * Idempotent: running it again reports what already holds and changes nothing.
 * `--check` reports only and exits 2 when something is pending, which is what
 * a CI job or a fresh pair of eyes wants.
 *
 * Requires a `gh` token with the `project` scope:
 *   gh auth refresh -s project
 */
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const FIELDS = [
  { name: 'Priority', options: ['P0', 'P1', 'P2', 'P3'] },
  { name: 'Impact', options: ['user-facing', 'internal'] },
];

const DEFAULT_TITLE = 'hot-start-gh triage';

// Returns either the parsed options or the exit code that ends the run, so the
// caller decides when the process stops.
function parseArgs(argv, out, err) {
  const options = { title: DEFAULT_TITLE, owner: null, check: false, sync: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--check') {
      options.check = true;
    } else if (arg === '--sync') {
      options.sync = true;
    } else if (arg === '--project-title') {
      options.title = argv[(index += 1)];
    } else if (arg.startsWith('--project-title=')) {
      options.title = arg.slice('--project-title='.length);
    } else if (arg === '--owner') {
      options.owner = argv[(index += 1)];
    } else if (arg.startsWith('--owner=')) {
      options.owner = arg.slice('--owner='.length);
    } else if (arg === '--help' || arg === '-h') {
      out.write(
        `Usage: node tools/setup-project.mjs [options]\n` +
          `  --project-title "<title>"  defaults to "${DEFAULT_TITLE}"\n` +
          `  --owner <login>            defaults to the repository owner\n` +
          `  --sync                     add the open issues that are not on the board yet\n` +
          `  --check                    report only; exit 2 when something is pending\n`,
      );
      return { code: 0 };
    } else {
      err.write(`unknown argument: ${arg}\n`);
      return { code: 2 };
    }
  }
  return { options, code: null };
}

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

function scopeHint(detail) {
  if (/scope|forbidden|HTTP 403/i.test(detail)) {
    return 'hint: the token needs the project scope. Run `gh auth refresh -s project` and try again.';
  }
  if (/not logged in|auth/i.test(detail)) {
    return 'hint: run `gh auth login` first.';
  }
  return null;
}

// Signalled by throwing: `fail` is reached from the helpers below too, and the
// exit code is the caller's decision, not a second process.exit.
function fail(ctx, message, detail) {
  const hint = scopeHint(String(detail ?? ''));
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

function run(options, ctx) {
  const { gh, out } = ctx;
  const pending = [];

  const repo = gh(['repo', 'view', '--json', 'owner,name']);
  if (!repo.ok) fail(ctx, 'cannot read the repository', repo.stderr || repo.error);
  const { owner, name } = parseJson(repo.stdout, {});
  const ownerLogin = options.owner ?? owner?.login;
  if (!ownerLogin) fail(ctx, 'cannot determine the repository owner; pass --owner <login>');

  const listed = gh(['project', 'list', '--owner', ownerLogin, '--format', 'json', '--limit', '100']);
  if (!listed.ok) fail(ctx, 'cannot list projects', listed.stderr || listed.error);
  const projects = parseJson(listed.stdout, { projects: [] }).projects ?? [];
  let project = projects.find((entry) => entry.title === options.title);

  if (options.check) {
    if (project) {
      out.write(`project: "${project.title}" (#${project.number}) exists\n`);
    } else {
      pending.push(`project "${options.title}" does not exist`);
    }

    if (project) {
      const current = gh(['project', 'field-list', String(project.number), '--owner', ownerLogin, '--format', 'json']);
      if (!current.ok) fail(ctx, 'cannot read the fields', current.stderr || current.error);
      const present = new Set((parseJson(current.stdout, { fields: [] }).fields ?? []).map((field) => field.name));
      for (const field of FIELDS) {
        if (!present.has(field.name)) pending.push(`field "${field.name}" is missing`);
      }
      if (options.sync) {
        for (const item of unboard(ctx, project, ownerLogin)) pending.push(`issue ${item} is not on the board`);
      }
    }

    if (pending.length === 0) {
      out.write('project: up to date\n');
      return 0;
    }
    for (const item of pending) out.write(`pending: ${item}\n`);
    out.write(`\n${pending.length} change(s) pending. Re-run without --check to apply them.\n`);
    return 2;
  }

  if (project) {
    out.write(`project: found "${project.title}" (#${project.number})\n`);
  } else {
    const created = gh(['project', 'create', '--owner', ownerLogin, '--title', options.title, '--format', 'json']);
    if (!created.ok) fail(ctx, 'cannot create the project', created.stderr || created.error);
    project = parseJson(created.stdout, {});
    out.write(`project: created "${options.title}" (#${project.number})\n`);
  }

  const linked = gh(['project', 'link', String(project.number), '--owner', ownerLogin, '--repo', `${ownerLogin}/${name}`]);
  if (linked.ok) {
    out.write(`repository: linked ${ownerLogin}/${name}\n`);
  } else if (/already linked/i.test(linked.stderr)) {
    out.write(`repository: already linked to ${ownerLogin}/${name}\n`);
  } else {
    ctx.err.write(`could not link the repository: ${linked.stderr}\n`);
  }

  const existing = gh(['project', 'field-list', String(project.number), '--owner', ownerLogin, '--format', 'json']);
  if (!existing.ok) fail(ctx, 'cannot read the fields', existing.stderr || existing.error);
  const fields = parseJson(existing.stdout, { fields: [] }).fields ?? [];
  const present = new Set(fields.map((field) => field.name));

  for (const field of FIELDS) {
    if (present.has(field.name)) {
      const current = fields.find((entry) => entry.name === field.name);
      const existingOptions = (current?.options ?? []).map((option) => option.name);
      const missing = field.options.filter((option) => !existingOptions.includes(option));
      // Rewriting a single-select field replaces its options and drops the
      // values already chosen, so divergence is reported, never "fixed".
      out.write(
        missing.length === 0
          ? `field: "${field.name}" exists with ${existingOptions.join(', ')}\n`
          : `field: "${field.name}" exists, missing option(s) ${missing.join(', ')} — add them in the Project settings\n`,
      );
      continue;
    }
    const created = gh([
      'project',
      'field-create',
      String(project.number),
      '--owner',
      ownerLogin,
      '--name',
      field.name,
      '--data-type',
      'SINGLE_SELECT',
      '--single-select-options',
      field.options.join(','),
      '--format',
      'json',
    ]);
    if (!created.ok) fail(ctx, `cannot create field "${field.name}"`, created.stderr || created.error);
    out.write(`field: created "${field.name}" (${field.options.join(', ')})\n`);
  }

  reportAutoAdd(ctx, project, ownerLogin, owner?.type);

  if (options.sync) {
    const missing = unboard(ctx, project, ownerLogin);
    if (missing.length === 0) {
      out.write('board: every open issue is already on it\n');
    }
    for (const url of missing) {
      const added = gh(['project', 'item-add', String(project.number), '--owner', ownerLogin, '--url', url]);
      if (!added.ok) fail(ctx, `cannot add ${url} to the board`, added.stderr || added.error);
      out.write(`board: added ${url}\n`);
    }
  }

  out.write('project setup complete\n');
  return 0;
}

/**
 * GitHub's own "Auto-add to project" is a workflow, and the API exposes
 * `deleteProjectV2Workflow` and nothing else: no mutation creates or enables
 * one. So this is reported, never silently assumed — and it is never a pending
 * change, because no script can satisfy it and a gate that cannot close is a
 * gate people learn to ignore.
 */
function reportAutoAdd(ctx, project, ownerLogin, ownerType) {
  const { gh, out } = ctx;
  // One line on purpose: this argument travels through cmd.exe on Windows, and
  // a newline inside it does not survive the trip.
  const query =
    'query($owner: String!, $number: Int!) { repositoryOwner(login: $owner) { ' +
    '... on User { projectV2(number: $number) { workflows(first: 20) { nodes { name enabled } } } } ' +
    '... on Organization { projectV2(number: $number) { workflows(first: 20) { nodes { name enabled } } } } } }';

  const result = gh(['api', 'graphql', '-f', `query=${query}`, '-F', `owner=${ownerLogin}`, '-F', `number=${project.number}`]);
  if (!result.ok) {
    out.write(`auto-add: could not be read (${(result.stderr || result.error || '').split('\n')[0]}); check it by hand\n`);
    return;
  }

  const workflows = parseJson(result.stdout, {})?.data?.repositoryOwner?.projectV2?.workflows?.nodes ?? [];
  const autoAdd = workflows.find((entry) => /auto-add(?! sub-issues)/i.test(entry.name) && entry.enabled);

  if (autoAdd) {
    out.write('auto-add: "Auto-add to project" is enabled\n');
    return;
  }

  const base = ownerType === 'Organization' ? `https://github.com/orgs/${ownerLogin}` : `https://github.com/users/${ownerLogin}`;
  out.write(
    'manual: enable "Auto-add to project" once in the interface; the API only exposes deleteProjectV2Workflow, so no script can create it:\n' +
      `  ${base}/projects/${project.number}/workflows\n` +
      '  filter: is:issue is:open. Until then, `node tools/setup-project.mjs --sync` is the catch-up.\n',
  );
}

/**
 * The open issues that are not on the board yet. Reading this before writing
 * anything is what makes `--sync` idempotent and `--check` honest.
 */
function unboard(ctx, project, ownerLogin) {
  const { gh } = ctx;
  const open = gh(['issue', 'list', '--state', 'open', '--json', 'url', '--limit', '500']);
  if (!open.ok) fail(ctx, 'cannot list the open issues', open.stderr || open.error);
  const issues = parseJson(open.stdout, []).map((issue) => issue.url);

  const items = gh(['project', 'item-list', String(project.number), '--owner', ownerLogin, '--format', 'json', '--limit', '500']);
  if (!items.ok) fail(ctx, 'cannot list the board items', items.stderr || items.error);
  const onBoard = new Set(
    (parseJson(items.stdout, { items: [] }).items ?? []).map((item) => item.content?.url).filter(Boolean),
  );

  return issues.filter((url) => !onBoard.has(url));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
