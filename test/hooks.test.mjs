import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../src/templates/hooks/tools/validate-commit-msg.mjs';

test('accepts a conventional commit with a scope and an issue reference', () => {
  assert.deepEqual(validate('feat(scope): add the thing (#12)'), { ok: true, problems: [] });
});

test('accepts a breaking change marker', () => {
  assert.equal(validate('fix(api)!: drop the legacy field').ok, true);
});

test('accepts every documented type', () => {
  for (const type of ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert']) {
    assert.equal(validate(`${type}: do something`).ok, true, type);
  }
});

test('rejects a capitalised type', () => {
  const result = validate('Feat: do something');
  assert.equal(result.ok, false);
  assert.match(result.problems.join(' '), /not a Conventional Commit/);
});

test('rejects a missing colon', () => {
  assert.equal(validate('feat do something').ok, false);
});

test('rejects a subject over the limit', () => {
  const result = validate(`feat: ${'a'.repeat(120)}`);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(' '), /limit is 100/);
});

test('rejects a subject that ends with a period', () => {
  const result = validate('feat: do something.');
  assert.equal(result.ok, false);
  assert.match(result.problems.join(' '), /must not end with a period/);
});

test('ignores merge, revert and fixup commits', () => {
  assert.equal(validate("Merge branch 'main' into develop").ok, true);
  assert.equal(validate('Revert "feat: something"').ok, true);
  assert.equal(validate('fixup! feat: something').ok, true);
});

test('ignores comment lines and blank lines', () => {
  assert.equal(validate('# a comment\n\nfeat: do something\n').ok, true);
});

test('rejects an empty message', () => {
  assert.equal(validate('   \n\n').ok, false);
});
