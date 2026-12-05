#!/usr/bin/env node
/**
 * Portable test runner. Node 20 does not expand a quoted nested glob under
 * test/ the way Node 22 does, and passing the bare test directory fails on
 * Windows (treated as a module). Recurse for *.test.mjs and hand those paths
 * to node --test instead.
 */
import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DEFAULT_TEST_DIR = join(ROOT, 'test');

/**
 * Recursively collect every `*.test.mjs` under `dir`, sorted for stable order.
 * Paths are relative to the repository root so `node --test` reports cleanly.
 */
export async function findTestFiles(dir = DEFAULT_TEST_DIR, root = ROOT) {
  const found = [];

  async function walk(current) {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
        continue;
      }
      if (entry.isFile() && entry.name.endsWith('.test.mjs')) {
        found.push(relative(root, path));
      }
    }
  }

  await walk(dir);
  found.sort();
  return found;
}

export async function runTests({ testDir = DEFAULT_TEST_DIR, root = ROOT, spawn = spawnSync } = {}) {
  const files = await findTestFiles(testDir, root);
  if (files.length === 0) {
    process.stderr.write(`no *.test.mjs files under ${relative(root, testDir) || 'test'}/\n`);
    return 1;
  }

  const result = spawn(process.execPath, ['--test', ...files], {
    cwd: root,
    stdio: 'inherit',
  });

  if (result.error) {
    process.stderr.write(`${result.error.message}\n`);
    return 1;
  }
  return result.status ?? 1;
}

async function main() {
  return runTests();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await main());
}
