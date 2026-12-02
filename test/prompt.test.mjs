import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAsker, label } from '../src/prompt.mjs';

const scripted = (...answers) => {
  const remaining = [...answers];
  const seen = [];
  const ask = createAsker((prompt) => {
    seen.push(prompt);
    return remaining.shift() ?? '';
  });
  return { ask, seen };
};

const text = { id: 'name', type: 'text', prompt: 'Project name' };
const confirm = { id: 'layer:docs', type: 'confirm', prompt: 'Documentation system' };
const select = { id: 'language', type: 'select', prompt: 'Language', choices: ['en', 'es'] };

test('enter accepts the default and a dash clears it', async () => {
  const { ask } = scripted('', '-');
  assert.equal(await ask(text, 'demo'), 'demo');
  assert.equal(await ask(text, 'demo'), '');
});

test('a confirm reads yes and no, defaulting to yes', async () => {
  const { ask } = scripted('', 'n', 'no', 'y');
  assert.equal(await ask(confirm, true), true);
  assert.equal(await ask(confirm, true), false);
  assert.equal(await ask(confirm, true), false);
  assert.equal(await ask(confirm, false), true);
});

test('a select only accepts one of its choices', async () => {
  const { ask } = scripted('es');
  assert.equal(await ask(select, 'en'), 'es');
  const invalid = scripted('fr');
  await assert.rejects(() => invalid.ask(select, 'en'), /"fr" is not one of en, es/);
});

test('the prompt shows the default so the reader can accept it', () => {
  assert.match(label(text, 'demo'), /\[demo\]/);
  assert.match(label(confirm, true), /\[Y\/n\]/);
  assert.match(label(confirm, false), /\[y\/N\]/);
  assert.match(label(select, 'en'), /\(en\/es\) \[en\]/);
});
