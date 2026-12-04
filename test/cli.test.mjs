import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listEntries, readIfExists } from '../src/fs.mjs';
import { withTempDir } from './helpers.mjs';

const BIN = fileURLToPath(new URL('../bin/hot-start-gh.mjs', import.meta.url));

function cli(args) {
  return spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });
}

test('a missing file reads as absent, a wrong path type does not', async () => {
  await withTempDir(async (dir) => {
    assert.equal(await readIfExists(join(dir, 'nothing-here.md')), null);

    await writeFile(join(dir, 'plain-file.md'), 'content\n');
    await assert.rejects(() => listEntries(join(dir, 'plain-file.md')), /is a file, not a directory/);
  });
});

test('the CLI refuses a flag that belongs to another command', () => {
  const result = cli(['configure', '.', '--check']);
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /--check belongs to upgrade, not `configure`/);
});

test('the CLI refuses a misspelled option instead of treating it as a value', () => {
  const result = cli(['upgrade', '--aaply', '.']);
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /unknown option --aaply/);
});
