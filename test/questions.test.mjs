import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYERS, QUESTIONS, layerDefaults, resolveDefaults, validateAnswers, visibleQuestions } from '../src/questions.mjs';

test('every layer is enabled by default, so pressing enter yields a working project', () => {
  const defaults = layerDefaults();
  assert.equal(Object.keys(defaults).length, LAYERS.length);
  assert.ok(Object.values(defaults).every((value) => value === true));
});

test('question ids are unique', () => {
  const ids = QUESTIONS.map((question) => question.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('flags are unique, so the CLI cannot be ambiguous', () => {
  const flags = QUESTIONS.map((question) => question.flag);
  assert.equal(new Set(flags).size, flags.length);
});

test('every layer has exactly one question and one flag of its own', () => {
  for (const layer of LAYERS) {
    const matches = QUESTIONS.filter((question) => question.layer === layer.id);
    assert.equal(matches.length, 1, `layer ${layer.id}`);
    assert.equal(matches[0].type, 'confirm');
  }
});

test('resolveDefaults completes the answer set without interaction', () => {
  const answers = resolveDefaults({ name: 'demo' });
  for (const question of visibleQuestions(answers)) {
    assert.notEqual(answers[question.id], undefined, `${question.id} has no default`);
  }
  assert.equal(answers.layers.docs, true);
  assert.equal(answers.projectTitle, 'demo');
});

test('a disabled layer still resolves its dependants consistently', () => {
  const answers = resolveDefaults({ name: 'demo', layers: { project: false } });
  const visible = visibleQuestions(answers).map((question) => question.id);
  assert.equal(visible.includes('projectTitle'), false, 'projectTitle is only asked when the project layer is on');
});

test('validation rejects a name that is not package-safe', () => {
  const answers = resolveDefaults({ name: 'My Project' });
  assert.match(validateAnswers(answers).join('\n'), /name: use lowercase/);
});

test('validation rejects a value outside a select', () => {
  const answers = resolveDefaults({ name: 'demo', license: 'WTFPL' });
  assert.match(validateAnswers(answers).join('\n'), /not one of/);
});

test('validation accepts the defaults it generated itself', () => {
  assert.deepEqual(validateAnswers(resolveDefaults({ name: 'demo' })), []);
});
