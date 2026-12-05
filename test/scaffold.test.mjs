import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runNew, runConfigure } from '../src/index.mjs';
import { withTempDir, listFiles, readText, exists } from './helpers.mjs';

const VERSION = '0.1.0';
const silent = { log() {} };

function node(args, cwd) {
  return spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
}

test('a fresh scaffold is self-consistent: its own docs check passes', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await runNew({ args: [target], flags: { yes: true, name: 'demo-project' }, baseVersion: VERSION, out: silent });

    const files = await listFiles(target);
    assert.ok(files.includes('hot-start-gh.json'));
    assert.ok(files.includes('docs/index.md'));
    assert.ok(files.filter((path) => path.startsWith('.hot-start-gh/baseline/')).length > 10);

    const check = node(['tools/check-docs.mjs'], target);
    assert.equal(check.status, 0, `docs check failed:\n${check.stdout}\n${check.stderr}`);
  });
});

test('the docs check fails on an unregistered document and names it', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await runNew({ args: [target], flags: { yes: true, name: 'demo-project' }, baseVersion: VERSION, out: silent });
    await writeFile(join(target, 'docs/knowledge/orphan.md'), '# Orphan\n');

    const check = node(['tools/check-docs.mjs'], target);
    assert.equal(check.status, 1);
    assert.match(check.stdout, /docs\/knowledge\/orphan\.md: is not registered/);
  });
});

test('the docs check fails on a broken relative link', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await runNew({ args: [target], flags: { yes: true, name: 'demo-project' }, baseVersion: VERSION, out: silent });
    const indexPath = join(target, 'docs/index.md');
    const original = await readText(target, 'docs/index.md');
    await writeFile(indexPath, `${original}\n[missing](knowledge/nowhere.md)\n`);

    const check = node(['tools/check-docs.mjs'], target);
    assert.equal(check.status, 1);
    assert.match(check.stdout, /links to a missing file: knowledge\/nowhere\.md/);
  });
});

test('the docs check emits parseable JSON', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await runNew({ args: [target], flags: { yes: true, name: 'demo-project' }, baseVersion: VERSION, out: silent });
    await writeFile(join(target, 'docs/knowledge/orphan.md'), '# Orphan\n');

    const check = node(['tools/check-docs.mjs', '--json'], target);
    const parsed = JSON.parse(check.stdout);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.problems.length, 1);
  });
});

test('every generated helper script parses', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await runNew({ args: [target], flags: { yes: true, name: 'demo-project' }, baseVersion: VERSION, out: silent });
    const scripts = (await listFiles(target)).filter((path) => path.startsWith('tools/'));
    assert.ok(scripts.length >= 4);
    for (const script of scripts) {
      const check = node(['--check', join(target, script)]);
      assert.equal(check.status, 0, `${script}: ${check.stderr}`);
    }
  });
});

test('a Spanish scaffold ships the Spanish corpus and the same paths', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await runNew({
      args: [target],
      flags: { yes: true, name: 'demo-project', language: 'es' },
      baseVersion: VERSION,
      out: silent,
    });
    const router = await readText(target, 'docs/index.md');
    assert.match(router, /Enrutador de conocimiento/);
    const check = node(['tools/check-docs.mjs'], target);
    assert.equal(check.status, 0, check.stdout);
  });
});

test('new refuses a non-empty directory and points at configure', async () => {
  await withTempDir(async (dir) => {
    await writeFile(join(dir, 'existing.txt'), 'x');
    await assert.rejects(
      () => runNew({ args: [dir], flags: { yes: true }, baseVersion: VERSION, out: silent }),
      /Use `configure` to adopt an existing project/,
    );
  });
});

test('configure preserves an existing file and refuses to manage it', async () => {
  await withTempDir(async (dir) => {
    await mkdir(join(dir, 'docs'), { recursive: true });
    await writeFile(join(dir, 'docs/index.md'), '# My own router\n');
    const result = await runConfigure({ args: [dir], flags: { yes: true, name: 'legacy' }, baseVersion: VERSION, out: silent });

    assert.equal(await readText(dir, 'docs/index.md'), '# My own router\n');
    assert.equal('docs/index.md' in result.manifest.managed, false);
    assert.ok(result.skipped.some((entry) => entry.path === 'docs/index.md'));
    assert.ok(result.created.includes('AGENTS.md'));
  });
});

test('configure does not leave an incoherent documentation corpus behind', async () => {
  await withTempDir(async (dir) => {
    await mkdir(join(dir, 'docs'), { recursive: true });
    await writeFile(join(dir, 'docs/index.md'), '# My own router\n');
    await runConfigure({ args: [dir], flags: { yes: true, name: 'legacy' }, baseVersion: VERSION, out: silent });

    assert.equal(await exists(dir, 'docs/knowledge/triage.md'), false);
    assert.equal(await exists(dir, 'tools/check-docs.mjs'), false);
    assert.ok(await exists(dir, 'tools/setup-hooks.mjs'));
  });
});

test('configure --force replaces a file and takes ownership of it', async () => {
  await withTempDir(async (dir) => {
    await mkdir(join(dir, 'docs'), { recursive: true });
    await writeFile(join(dir, 'docs/index.md'), '# My own router\n');
    const result = await runConfigure({
      args: [dir],
      flags: { yes: true, name: 'legacy', force: true },
      baseVersion: VERSION,
      out: silent,
    });
    assert.ok(result.overwritten.includes('docs/index.md'));
    assert.ok('docs/index.md' in result.manifest.managed);
    assert.match(await readText(dir, 'docs/index.md'), /Knowledge router/);
  });
});

test('a guided scaffold uses the answers typed in, not the defaults', async () => {
  await withTempDir(async (dir) => {
    const { createAsker } = await import('../src/prompt.mjs');
    const typed = ['demo', 'A demo', 'none', 'es'];
    const ask = createAsker(() => (typed.length > 0 ? typed.shift() : ''));

    const target = join(dir, 'app');
    const result = await runNew({ args: [target], flags: {}, baseVersion: '0.1.0', out: { log() {} }, ask });

    assert.equal(result.answers.name, 'demo');
    assert.equal(result.answers.description, 'A demo');
    assert.equal(result.answers.license, 'none');
    assert.equal(result.answers.language, 'es', 'the typed language must reach the generated project');
    assert.match(await readText(target, 'docs/index.md'), /Enrutador de conocimiento/, 'the generated corpus is in Spanish');
  });
});

test('a fresh scaffold refuses a command that needs a package.json it does not write', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await assert.rejects(
      () => runNew({ args: [target], flags: { yes: true, name: 'demo', 'test-command': 'npm test' }, baseVersion: '0.2.0', out: { log() {} } }),
      /no package\.json/,
      'answering `npm test` in an empty directory cannot work: nothing defines that script',
    );
  });
});

test('a command that runs on its own is accepted and wired into the workflow', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await runNew({
      args: [target],
      flags: { yes: true, name: 'demo', 'test-command': 'node --test' },
      baseVersion: '0.2.0',
      out: { log() {} },
    });
    const workflow = await readText(target, '.github/workflows/checks.yml');
    assert.match(workflow, /run: node --test/);
  });
});

test('the default answers produce a workflow with no step that cannot pass', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await runNew({ args: [target], flags: { yes: true, name: 'demo' }, baseVersion: '0.2.0', out: { log() {} } });
    const workflow = await readText(target, '.github/workflows/checks.yml');
    assert.equal(/npm test/.test(workflow), false, 'no gate may reference a script the scaffold does not define');
  });
});

test('an adopted project with a package.json may use its own scripts', async () => {
  await withTempDir(async (dir) => {
    const target = join(dir, 'app');
    await mkdir(target, { recursive: true });
    await writeFile(join(target, 'package.json'), '{\n  "name": "app",\n  "scripts": { "test": "node --test" }\n}\n');

    const result = await runConfigure({
      args: [target],
      flags: { yes: true, name: 'app', 'test-command': 'npm test' },
      baseVersion: '0.2.0',
      out: { log() {} },
    });
    assert.equal(result.answers.testCommand, 'npm test', 'an existing project already defines that script');
    assert.match(await readText(target, '.github/workflows/checks.yml'), /run: npm test/);
  });
});
