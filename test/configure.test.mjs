import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runNew, runConfigure, runUpgrade } from '../src/index.mjs';
import { withTempDir } from './helpers.mjs';

const VERSION = '0.1.0';
const silent = { log() {} };

async function scaffold(dir, flags = {}) {
  const target = join(dir, 'app');
  await runNew({ args: [target], flags: { yes: true, name: 'demo-project', ...flags }, baseVersion: VERSION, out: silent });
  return target;
}

function kindsByPath(actions) {
  return Object.fromEntries(actions.map((action) => [action.path, action.kind]));
}

test('re-running configure keeps the answers the project already recorded', async () => {
  await withTempDir(async (dir) => {
    const target = await scaffold(dir, { language: 'es', 'layer-project': false });

    const result = await runConfigure({ args: [target], flags: { yes: true }, baseVersion: VERSION, out: silent });

    assert.equal(result.answers.language, 'es', 'configure must not reset the stored language to the default');
    assert.equal(result.answers.layers.project, false, 'configure must not re-enable a layer the project disabled');

    const upgrade = await runUpgrade({ args: [target], flags: {}, baseVersion: VERSION, out: silent });
    assert.deepEqual(upgrade.pending, [], 'a project that was just configured must be up to date');
  });
});

test('a file skipped in favour of the local copy stays managed', async () => {
  await withTempDir(async (dir) => {
    const target = await scaffold(dir);
    await writeFile(join(target, 'docs/index.md'), '# My own router\n');

    await runConfigure({ args: [target], flags: { yes: true }, baseVersion: VERSION, out: silent });

    const upgrade = await runUpgrade({ args: [target], flags: {}, baseVersion: VERSION, out: silent });
    const kinds = kindsByPath(upgrade.actions);

    assert.equal(kinds['docs/index.md'], 'keep', 'the edited router is still ours, so it is kept, not orphaned');
    assert.equal(kinds['docs/knowledge/writing-docs.md'], 'unchanged', 'the skipped corpus stays managed');
    assert.deepEqual(upgrade.pending, [], 'nothing is pending after adopting a project whose files were kept');
  });
});
