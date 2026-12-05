import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findTestFiles } from '../tools/run-tests.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TEST_DIR = join(ROOT, 'test');

test('findTestFiles lists every *.test.mjs under test/', async () => {
  const files = await findTestFiles(TEST_DIR);
  const names = new Set(files.map((path) => basename(path)));

  assert.ok(files.length >= 13, `expected the known suite size, got ${files.length}`);
  for (const known of ['cli.test.mjs', 'scaffold.test.mjs', 'hooks.test.mjs', 'run-tests.test.mjs']) {
    assert.ok(names.has(known), `missing ${known}`);
  }
  assert.equal(
    files.every((path) => path.endsWith('.test.mjs')),
    true,
    'only *.test.mjs files',
  );
});
