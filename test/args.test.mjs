import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, ArgError, assertFlagsFor } from '../src/args.mjs';

test('takes the command from the first positional', () => {
  const parsed = parseArgs(['new', 'my-app']);
  assert.equal(parsed.command, 'new');
  assert.deepEqual(parsed.args, ['my-app']);
});

test('reads a value flag', () => {
  const parsed = parseArgs(['new', '--name', 'demo']);
  assert.equal(parsed.flags.name, 'demo');
});

test('reads --key=value', () => {
  assert.equal(parseArgs(['new', '--name=demo']).flags.name, 'demo');
});

test('a boolean never swallows the next argument', () => {
  const parsed = parseArgs(['new', '--print', 'my-app']);
  assert.equal(parsed.flags.print, true);
  assert.deepEqual(parsed.args, ['my-app']);
});

test('a --no- prefix turns a flag off', () => {
  assert.equal(parseArgs(['new', '--no-layer-project']).flags['layer-project'], false);
  assert.equal(parseArgs(['new', '--no-force']).flags.force, false);
});

test('collects repeated --field pairs', () => {
  const parsed = parseArgs(['upgrade', '--field', 'name=demo', '--field', 'language=es']);
  assert.deepEqual(parsed.fields, { name: 'demo', language: 'es' });
});

test('keeps an = inside a field value', () => {
  assert.deepEqual(parseArgs(['upgrade', '--field', 'command=a=b']).fields, { command: 'a=b' });
});

test('rejects a --field without a pair', () => {
  assert.throws(() => parseArgs(['upgrade', '--field']), ArgError);
  assert.throws(() => parseArgs(['upgrade', '--field', 'nope']), ArgError);
});

test('supports the short help and version flags', () => {
  assert.equal(parseArgs(['-h']).command, 'help');
  assert.equal(parseArgs(['-v']).command, 'version');
});

test('rejects an unknown short option', () => {
  assert.throws(() => parseArgs(['-x']), ArgError);
});

test('a bare -- passes the rest through as positionals', () => {
  const parsed = parseArgs(['new', '--', '--weird-dir']);
  assert.deepEqual(parsed.args, ['--weird-dir']);
});

test('an unknown option is rejected instead of swallowing the directory', () => {
  assert.throws(() => parseArgs(['upgrade', '--aaply', '.']), /unknown option --aaply/);
});

test('an option that takes a value refuses to become a boolean', () => {
  assert.throws(() => parseArgs(['new', '--config']), /--config needs a value/);
});

test('a flag is refused by the commands that do not use it', () => {
  assert.throws(() => assertFlagsFor('configure', { check: true }), /--check belongs to upgrade/);
  assert.throws(() => assertFlagsFor('new', { apply: true }), /--apply belongs to upgrade/);
  assert.doesNotThrow(() => assertFlagsFor('upgrade', { check: true }));
});
