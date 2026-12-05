import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan } from '../src/plan.mjs';
import { resolveDefaults } from '../src/questions.mjs';

const plan = (overrides = {}) => buildPlan(resolveDefaults({ name: 'demo', ...overrides }), { baseVersion: '0.2.0' });

test('intake never puts a second status on an issue that already has one', () => {
  const workflow = plan().files.get('.github/workflows/triage.yml');
  assert.match(workflow, /select\(startswith\("status:"\)\)/, 'it reads the status labels the issue already carries');
  assert.match(workflow, /if \[ -n "\$STATUS" \]; then/, 'a present status stops the labelling');
  assert.equal(/unless it already carries a status/.test(workflow), true, 'the step says what it does');
});

test('approving clears every other status label, not only needs-triage', () => {
  const tool = plan().files.get('tools/approve-issue.mjs');
  assert.match(tool, /name\.startsWith\('status:'\) && name !== APPROVED/, 'every conflicting status is collected');
  assert.match(tool, /--remove-label/, 'and removed in the same edit');
  assert.equal(/labels\.includes\(NEEDS_TRIAGE\) \?/.test(tool), false, 'the needs-triage-only removal is gone');
});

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
  const boardStep = plan().files.get('.github/workflows/triage.yml').split('add the issue to the board')[1] ?? '';
  assert.match(boardStep, /if: env\.PROJECT_TOKEN != ''/, 'it skips itself when no credential is configured');
  assert.match(boardStep, /export GH_TOKEN="\$PROJECT_TOKEN"/, 'it authenticates with that credential, not the default one');
});

test('a configured credential that cannot reach the board fails loudly', () => {
  const boardStep = plan().files.get('.github/workflows/triage.yml').split('add the issue to the board')[1] ?? '';
  assert.match(boardStep, /exit 1/, 'a broken configuration stops the workflow instead of looking green');
  assert.equal(/exit 0/.test(boardStep), false, 'silence is what the reviewer warned about');
  assert.match(boardStep, /::error::/, 'the message is surfaced as an annotation');
});

test('a title with an apostrophe or a newline cannot break the generated workflow', () => {
  const workflow = plan({ projectTitle: "Ana's board" }).files.get('.github/workflows/triage.yml');
  assert.equal(workflow.includes("TITLE: 'Ana''s board'"), true, 'the quote is doubled, as a YAML scalar requires');

  const multiline = plan({ projectTitle: "Ana's\nboard" }).files.get('.github/workflows/triage.yml');
  assert.equal(multiline.includes('TITLE: \'Ana\'\'s board\''), true, 'the newline is flattened instead of ending the scalar');
});

test('closing an issue replaces every other status with status:done', () => {
  const workflow = plan().files.get('.github/workflows/triage.yml');
  const closed = workflow.split("github.event.action == 'closed'")[1] ?? '';
  assert.match(closed, /select\(startswith\("status:"\) and \. != "status:done"\)/, 'every open status is collected');
  assert.match(closed, /--add-label "status:done"/, 'status:done is applied');
  assert.match(closed, /--remove-label "\$OTHER"/, 'the other statuses leave in the same edit');
  assert.equal(/add-label "?status:approved/.test(closed), false, 'close never approves');
});

test('reopening an issue restores status:needs-triage and clears status:done', () => {
  const workflow = plan().files.get('.github/workflows/triage.yml');
  const reopened = workflow.split("github.event.action == 'reopened'")[1] ?? '';
  assert.match(reopened, /select\(startswith\("status:"\) and \. != "status:needs-triage"\)/, 'status:done and any other status are collected');
  assert.match(reopened, /--add-label "status:needs-triage"/, 'needs-triage is restored');
  assert.match(reopened, /--remove-label "\$OTHER"/, 'status:done leaves in the same edit');
  assert.equal(/add-label "?status:approved/.test(reopened), false, 'reopen never re-approves');
});

test('triage docs name status:done and the close/reopen policy', () => {
  const doc = plan().files.get('docs/knowledge/triage.md');
  assert.match(doc, /`status:done`/, 'the closed status is in the taxonomy table');
  assert.match(doc, /Closed \(merge keyword or by hand\)/, 'close behaviour is documented');
  assert.match(doc, /Reopened/, 'reopen behaviour is documented');
  assert.match(doc, /does \*\*not\*\* restore a previous `status:approved`/, 'reopen does not invent approval');
  assert.match(doc, /Project board field/, 'the board Done field stays separate from the label');
});
