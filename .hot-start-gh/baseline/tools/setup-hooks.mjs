#!/usr/bin/env node
/**
 * Point git at the versioned hooks in .githooks/ instead of copying files into
 * .git/hooks, which is the only way hook changes can be reviewed in a diff.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const HOOKS_DIR = '.githooks';

function git(args) {
  return spawnSync('git', args, { encoding: 'utf8', shell: process.platform === 'win32' });
}

const inside = git(['rev-parse', '--is-inside-work-tree']);
if (inside.status !== 0 || inside.stdout.trim() !== 'true') {
  process.stderr.write('not a git repository: run this from the project root after `git init`\n');
  process.exit(1);
}

if (!existsSync(HOOKS_DIR)) {
  process.stderr.write(`${HOOKS_DIR}/ does not exist\n`);
  process.exit(1);
}

const configured = git(['config', 'core.hooksPath', HOOKS_DIR]);
if (configured.status !== 0) {
  process.stderr.write(`could not set core.hooksPath: ${configured.stderr.trim()}\n`);
  process.exit(1);
}
process.stdout.write(`git: core.hooksPath = ${HOOKS_DIR}\n`);

for (const entry of readdirSync(HOOKS_DIR)) {
  if (entry.startsWith('.')) continue;
  const path = join(HOOKS_DIR, entry);
  try {
    chmodSync(path, 0o755);
    process.stdout.write(`made executable: ${path}\n`);
  } catch (error) {
    process.stdout.write(`could not change mode of ${path} (${error.code ?? error.message}); git for Windows runs hooks regardless\n`);
  }
}

process.stdout.write('hooks installed\n');
