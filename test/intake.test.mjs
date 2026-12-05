import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan } from '../src/plan.mjs';
import { resolveDefaults } from '../src/questions.mjs';

const plan = (overrides = {}) => buildPlan(resolveDefaults({ name: 'demo', ...overrides }), { baseVersion: '0.2.0' });

test('the board is wired into intake only when a board exists', () => {
  const workflow = plan().files.get('.github/workflows/triage.yml');
  assert.match(workflow, /gh project item-add/, 'a new issue is added to the board');
  assert.match(workflow, /secrets\./, 'the extra credential is referenced, never written');
  assert.equal(/gh project item-add/.test(workflow.split('add the issue to the board')[0]), false, 'the board step is its own step');

  const script = plan().files.get('tools/setup-project.mjs');
  assert.match(script, /deleteProjectV2Workflow/, 'the manual step names why it cannot be automated');

  const withoutBoard = plan({ layers: { project: false } }).files.get('.github/workflows/triage.yml');
  assert.equal(withoutBoard.includes('item-add'), false, 'no board, no board step');
});

test('the board step cannot run on the workflow token alone', () => {
  const workflow = plan().files.get('.github/workflows/triage.yml');
  const boardStep = workflow.split('add the issue to the board')[1] ?? '';
  assert.match(boardStep, /if: env\.PROJECT_TOKEN != ''/, 'it skips itself when no credential is configured');
  assert.match(boardStep, /export GH_TOKEN="\$PROJECT_TOKEN"/, 'it authenticates with that credential, not the default one');
});
