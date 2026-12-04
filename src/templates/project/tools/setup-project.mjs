#!/usr/bin/env node
/**
 * Ensure the repository has a GitHub Project with two single-select fields,
 * Priority and Impact. Idempotent: running it again reports what already
 * exists and changes nothing.
 *
 * Requires a `gh` token with the `project` scope:
 *   gh auth refresh -s project
 */
import { spawnSync } from 'node:child_process';

const FIELDS = [
  { name: 'Priority', options: ['P0', 'P1', 'P2', 'P3'] },
  { name: 'Impact', options: ['user-facing', 'internal'] },
];

const DEFAULT_TITLE = '{{projectTitle}}';

// On Windows the arguments are joined into one command line, so an argument
// carrying a space — a label description, a project title — arrives as several
// arguments and `gh` answers with its usage text instead of doing the work.
const NEEDS_QUOTING = /[\s"]/;

function windowsSafe(args) {
  if (process.platform !== 'win32') return args;
  return args.map((arg) => (NEEDS_QUOTING.test(String(arg)) ? `"${String(arg).replace(/"/g, '\\"')}"` : arg));
}

function parseArgs(argv) {
  const options = { title: DEFAULT_TITLE, owner: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--project-title') {
      options.title = argv[index + 1];
      index += 1;
    } else if (arg.startsWith('--project-title=')) {
      options.title = arg.slice('--project-title='.length);
    } else if (arg === '--owner') {
      options.owner = argv[index + 1];
      index += 1;
    } else if (arg.startsWith('--owner=')) {
      options.owner = arg.slice('--owner='.length);
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write('Usage: node tools/setup-project.mjs [--project-title "<title>"] [--owner <login>]\n');
      process.exit(0);
    } else {
      process.stderr.write(`unknown argument: ${arg}\n`);
      process.exit(2);
    }
  }
  return options;
}

function gh(args) {
  const result = spawnSync('gh', windowsSafe(args), { encoding: 'utf8', shell: process.platform === 'win32' });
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
  if (/auth|not logged in/i.test(detail)) {
    return 'hint: run `gh auth login` first.';
  }
  return null;
}

function main() {
  const options = parseArgs(process.argv.slice(2));

  const repo = gh(['repo', 'view', '--json', 'owner,name']);
  if (!repo.ok) {
    process.stderr.write(`cannot read the repository: ${repo.stderr || repo.error}\n`);
    process.exit(1);
  }
  const { owner, name } = parseJson(repo.stdout, {});
  const ownerLogin = options.owner ?? owner?.login;
  if (!ownerLogin) {
    process.stderr.write('cannot determine the repository owner; pass --owner <login>\n');
    process.exit(1);
  }

  const listed = gh(['project', 'list', '--owner', ownerLogin, '--format', 'json', '--limit', '100']);
  if (!listed.ok) {
    const hint = scopeHint(listed.stderr);
    process.stderr.write(`cannot list projects: ${listed.stderr || listed.error}\n${hint ? `${hint}\n` : ''}`);
    process.exit(1);
  }
  const projects = parseJson(listed.stdout, { projects: [] }).projects ?? [];
  let project = projects.find((entry) => entry.title === options.title);

  if (project) {
    process.stdout.write(`project: found "${project.title}" (#${project.number})\n`);
  } else {
    const created = gh(['project', 'create', '--owner', ownerLogin, '--title', options.title, '--format', 'json']);
    if (!created.ok) {
      const hint = scopeHint(created.stderr);
      process.stderr.write(`cannot create the project: ${created.stderr || created.error}\n${hint ? `${hint}\n` : ''}`);
      process.exit(1);
    }
    project = parseJson(created.stdout, {});
    process.stdout.write(`project: created "${options.title}" (#${project.number})\n`);
  }

  const linked = gh(['project', 'link', String(project.number), '--owner', ownerLogin, '--repo', `${ownerLogin}/${name}`]);
  if (linked.ok) {
    process.stdout.write(`repository: linked ${ownerLogin}/${name}\n`);
  } else if (/already linked/i.test(linked.stderr)) {
    process.stdout.write(`repository: already linked to ${ownerLogin}/${name}\n`);
  } else {
    process.stderr.write(`could not link the repository: ${linked.stderr}\n`);
  }

  const existing = gh(['project', 'field-list', String(project.number), '--owner', ownerLogin, '--format', 'json']);
  if (!existing.ok) {
    const hint = scopeHint(existing.stderr);
    process.stderr.write(`cannot read the fields: ${existing.stderr || existing.error}\n${hint ? `${hint}\n` : ''}`);
    process.exit(1);
  }
  const current = new Set((parseJson(existing.stdout, { fields: [] }).fields ?? []).map((field) => field.name));

  for (const field of FIELDS) {
    if (current.has(field.name)) {
      process.stdout.write(`field: "${field.name}" exists, left untouched\n`);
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
    if (!created.ok) {
      const hint = scopeHint(created.stderr);
      process.stderr.write(`cannot create field "${field.name}": ${created.stderr || created.error}\n${hint ? `${hint}\n` : ''}`);
      process.exit(1);
    }
    process.stdout.write(`field: created "${field.name}" (${field.options.join(', ')})\n`);
  }

  process.stdout.write('project setup complete\n');
}

main();
