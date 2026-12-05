import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildManifest,
  hash,
  normalizePath,
  parseManifest,
  serializeManifest,
  ManifestError,
} from '../src/manifest.mjs';

const files = new Map([
  ['docs/index.md', '# index\n'],
  ['.github\\workflows\\checks.yml', 'name: checks\n'],
]);

const answers = { name: 'demo', layers: { docs: true } };

test('hash is stable and content-sensitive', () => {
  assert.equal(hash('a'), hash('a'));
  assert.equal(hash('a').length, 64);
  assert.notEqual(hash('a'), hash('b'));
});

test('normalizes windows paths and leading ./', () => {
  assert.equal(normalizePath('.\\docs\\index.md'), 'docs/index.md');
  assert.equal(normalizePath('./docs/index.md'), 'docs/index.md');
});

test('builds a manifest with sorted, normalized, hashed paths', () => {
  const manifest = buildManifest({ version: '0.1.0', answers, files, generatedAt: '2026-01-01T00:00:00.000Z' });
  assert.equal(manifest.baseVersion, '0.1.0');
  assert.deepEqual(Object.keys(manifest.managed), ['.github/workflows/checks.yml', 'docs/index.md']);
  assert.equal(manifest.managed['docs/index.md'], hash('# index\n'));
  assert.equal(manifest.generatedAt, '2026-01-01T00:00:00.000Z');
});

test('a manifest requires the version that produced it', () => {
  assert.throws(() => buildManifest({ answers, files }), ManifestError);
});

test('round-trips through serialization', () => {
  const manifest = buildManifest({ version: '0.1.0', answers, files });
  const parsed = parseManifest(serializeManifest(manifest));
  assert.deepEqual(parsed, manifest);
});

test('rejects a manifest without the fields the update model needs', () => {
  assert.throws(() => parseManifest('not json'), /not valid JSON/);
  assert.throws(() => parseManifest('[]'), /expected an object/);
  assert.throws(() => parseManifest('{}'), /baseVersion/);
  assert.throws(() => parseManifest('{"baseVersion":"1.0.0"}'), /answers/);
  assert.throws(() => parseManifest('{"baseVersion":"1.0.0","answers":{}}'), /managed/);
});

test('rejects a managed entry that is not a sha256 hash', () => {
  const bad = JSON.stringify({ baseVersion: '1.0.0', answers: {}, managed: { 'a.md': 'nope' } });
  assert.throws(() => parseManifest(bad), /not a sha256 hash/);
});

test('rejects a managed entry with a backslash path', () => {
  const bad = JSON.stringify({ baseVersion: '1.0.0', answers: {}, managed: { 'a\\b.md': hash('x') } });
  assert.throws(() => parseManifest(bad), /forward slashes/);
});

test('the recorded hash survives a line-ending rewrite', () => {
  assert.equal(hash('a\r\nb\r\n'), hash('a\nb\n'), 'a checkout that adds CRLF must not look like a local edit');
  assert.notEqual(hash('a\nb\n'), hash('a\nb'));
});
