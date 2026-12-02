import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, renderDeep, RenderError } from '../src/render.mjs';

test('replaces a variable', () => {
  assert.equal(render('name: {{name}}', { name: 'demo' }), 'name: demo');
});

test('replaces the same variable everywhere and tolerates spacing', () => {
  assert.equal(render('{{ a }}/{{a}}/{{  a  }}', { a: 'x' }), 'x/x/x');
});

test('keeps single braces untouched, so JSON templates survive', () => {
  assert.equal(render('{ "key": "{{value}}" }', { value: 'v' }), '{ "key": "v" }');
});

test('reports a missing value instead of leaving a placeholder behind', () => {
  assert.throws(() => render('{{missing}}', {}, { file: 'demo.md' }), (error) => {
    assert.ok(error instanceof RenderError);
    assert.match(error.message, /demo\.md/);
    assert.match(error.message, /\{\{missing\}\}/);
    return true;
  });
});

test('reports an unresolved placeholder injected by a value', () => {
  assert.throws(() => render('{{a}}', { a: '{{b}}' }), /unresolved placeholder/);
});

test('renders deep values', () => {
  const output = renderDeep({ a: '{{name}}', list: ['{{name}}'], nested: { b: 1 } }, { name: 'n' });
  assert.deepEqual(output, { a: 'n', list: ['n'], nested: { b: 1 } });
});
