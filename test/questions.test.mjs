import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LAYERS,
  QUESTIONS,
  askAnswers,
  layerDefaults,
  levelList,
  levelLiteral,
  resolveDefaults,
  validateAnswers,
  visibleQuestions,
} from '../src/questions.mjs';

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
  assert.equal(answers.projectTitle, 'demo triage', 'the board is named after the project, not after nothing');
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

test('the questionnaire asks only what is still missing, and follows the answers', async () => {
  const asked = [];
  const answers = await askAnswers({
    given: { name: 'demo', language: 'es' },
    ask: async (question, current) => {
      asked.push(question.id);
      if (question.id === 'layer:project') return false;
      if (question.id === 'projectTitle') return 'must never be asked';
      return current;
    },
  });

  assert.equal(answers.name, 'demo');
  assert.equal(answers.language, 'es');
  assert.equal(asked.includes('name'), false, 'a given answer is not asked again');
  assert.equal(asked.includes('language'), false);
  assert.equal(asked.includes('projectTitle'), false, 'the Project title disappears with its layer');
  assert.equal(answers.layers.project, false);
});

test('the taxonomy levels are answers, not constants', () => {
  const byId = Object.fromEntries(QUESTIONS.map((question) => [question.id, question]));

  const expected = [
    ['priorityLevels', 'priority-levels', 'P0,P1,P2,P3'],
    ['impactLevels', 'impact-levels', 'user-facing,internal'],
    ['defaultPriority', 'default-priority', 'P2'],
    ['defaultImpact', 'default-impact', 'internal'],
  ];

  for (const [id, flag, fallback] of expected) {
    assert.ok(byId[id], `${id} is asked`);
    assert.equal(byId[id].flag, flag, `${id} has its own flag`);
    assert.equal(byId[id].type, 'text', `${id} is a comma-separated text answer`);
    assert.equal(byId[id].default, fallback, `${id} defaults to the value the taxonomy shipped with`);
  }
});

test('the level questions exist only while the taxonomy does', () => {
  const ids = ['priorityLevels', 'impactLevels', 'defaultPriority', 'defaultImpact'];

  for (const labels of [true, false]) {
    const visible = visibleQuestions(resolveDefaults({ name: 'demo', layers: { labels } })).map((question) => question.id);
    for (const id of ids) {
      assert.equal(visible.includes(id), labels, `${id} is asked when the labels layer is ${labels}`);
    }
  }
});

test('a comma-separated answer becomes the levels it names', () => {
  assert.deepEqual(levelList(' P0, P1 ,P2, '), ['P0', 'P1', 'P2']);
  assert.deepEqual(levelList(''), []);
  assert.deepEqual(levelList(undefined), []);
  assert.equal(levelLiteral('P0, P1'), '["P0","P1"]', 'a generated script can build one label per level');
});

test('a default outside the levels it belongs to is refused', () => {
  const priority = resolveDefaults({ name: 'demo', priorityLevels: 'P0,P1', defaultPriority: 'P2' });
  assert.deepEqual(validateAnswers(priority), ['defaultPriority: "P2" is not one of P0, P1']);

  const impact = resolveDefaults({ name: 'demo', impactLevels: 'user-facing', defaultImpact: 'internal' });
  assert.deepEqual(validateAnswers(impact), ['defaultImpact: "internal" is not one of user-facing']);
});

test('renaming the levels carries the matching defaults with it', () => {
  const answers = resolveDefaults({
    name: 'demo',
    priorityLevels: 'urgent,normal,low',
    defaultPriority: 'normal',
    impactLevels: 'customer,internal',
    defaultImpact: 'customer',
  });
  assert.deepEqual(validateAnswers(answers), []);
});

test('a level list is a list of unique single tokens', () => {
  const duplicate = validateAnswers(resolveDefaults({ name: 'demo', priorityLevels: 'P0, P0' }));
  assert.match(duplicate.join('\n'), /priorityLevels: "P0" is listed twice/);

  const spaced = validateAnswers(resolveDefaults({ name: 'demo', impactLevels: 'user facing,internal' }));
  assert.match(spaced.join('\n'), /impactLevels: "user facing" has whitespace; a level is a single token/);

  const empty = validateAnswers(resolveDefaults({ name: 'demo', priorityLevels: ',' }));
  assert.match(empty.join('\n'), /priorityLevels: name at least one level/);
});

test('the autolink pair is asked only while the Project layer is on', () => {
  const byId = Object.fromEntries(QUESTIONS.map((question) => [question.id, question]));

  const expected = [
    ['autolinkPrefix', 'autolink-prefix'],
    ['autolinkUrl', 'autolink-url'],
  ];
  for (const [id, flag] of expected) {
    assert.ok(byId[id], `${id} is asked`);
    assert.equal(byId[id].flag, flag, `${id} has its own flag`);
    assert.equal(byId[id].type, 'text', `${id} is typed, not selected`);
    assert.equal(byId[id].default, '', `${id} defaults to no autolink`);
  }

  for (const project of [true, false]) {
    const visible = visibleQuestions(resolveDefaults({ name: 'demo', layers: { project } })).map((question) => question.id);
    for (const [id] of expected) {
      assert.equal(visible.includes(id), project, `${id} is asked when the project layer is ${project}`);
    }
  }

  assert.deepEqual(validateAnswers(resolveDefaults({ name: 'demo' })), [], 'both empty is an answer: no autolink');
});

test('half an autolink is refused, whichever half it is', () => {
  const prefixOnly = resolveDefaults({ name: 'demo', autolinkPrefix: 'ENG-' });
  assert.deepEqual(validateAnswers(prefixOnly), ['autolinkPrefix: a key prefix needs the URL template it expands to']);

  const urlOnly = resolveDefaults({ name: 'demo', autolinkUrl: 'https://tracker.example.com/browse/<num>' });
  assert.deepEqual(validateAnswers(urlOnly), ['autolinkUrl: a URL template needs the key prefix it applies to']);

  const both = resolveDefaults({
    name: 'demo',
    autolinkPrefix: 'ENG-',
    autolinkUrl: 'https://tracker.example.com/browse/<num>',
  });
  assert.deepEqual(validateAnswers(both), []);
});

test('a question revealed by an earlier answer is asked in the same run', async () => {
  const asked = [];
  const answers = await askAnswers({
    given: { name: 'demo' },
    ask: async (question, current) => {
      asked.push(question.id);
      if (question.id === 'projectTitle') return 'My Board';
      return current;
    },
  });

  assert.equal(asked.includes('projectTitle'), true, 'the Project layer was on, so its title is asked');
  assert.equal(answers.projectTitle, 'My Board');
});
