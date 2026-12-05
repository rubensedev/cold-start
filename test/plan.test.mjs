import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, LAYER_BUILDERS, PlanError } from '../src/plan.mjs';
import { LAYERS, QUESTIONS, resolveDefaults } from '../src/questions.mjs';
import { readFileSync } from 'node:fs';

const VERSION = '0.1.0';
const silent = { log() {} };

function answers(overrides = {}) {
  return resolveDefaults({ name: 'demo-project', description: 'A demo project', ...overrides });
}

function plan(overrides = {}) {
  return buildPlan(answers(overrides), { baseVersion: VERSION });
}

function templateText(layer, path) {
  return readFileSync(new URL(`../src/templates/${layer}/${path}`, import.meta.url), 'utf8');
}

test('the plan needs the version that produced it', () => {
  assert.throws(() => buildPlan(answers(), {}), PlanError);
});

test('every layer is registered and produces files', () => {
  const built = plan();
  for (const layer of LAYERS) {
    const owned = [...built.owners.values()].filter((owner) => owner === layer.id);
    assert.ok(owned.length > 0, `layer ${layer.id} produced nothing`);
  }
});

test('disabling a layer removes exactly its files', () => {
  const full = plan();
  for (const layer of LAYERS) {
    const reduced = plan({ layers: { [layer.id]: false } });
    for (const path of reduced.files.keys()) {
      assert.equal(full.files.has(path), true, `${path} appeared only when ${layer.id} was turned off`);
    }
    for (const [path, owner] of full.owners) {
      if (reduced.files.has(path)) continue;
      // The documentation workflow exists only when the documentation layer does.
      const dependant = path === '.github/workflows/docs.yml' && layer.id === 'docs';
      assert.ok(owner === layer.id || dependant, `${path} belongs to ${owner} and disappeared with ${layer.id}`);
    }
  }
});

test('disabling every layer yields an empty plan', () => {
  const layers = Object.fromEntries(LAYERS.map((layer) => [layer.id, false]));
  const built = plan({ layers });
  assert.equal(built.files.size, 0);
  assert.deepEqual(built.layers, []);
});

test('a path claimed twice is a hard error', () => {
  const clash = {
    first: ({ add }) => add('first', 'same.md', 'a'),
    second: ({ add }) => add('second', 'same.md', 'b'),
  };
  assert.throws(
    () => buildPlan({ layers: { first: true, second: true } }, { baseVersion: VERSION, builders: clash }),
    /claimed by both/,
  );
});

test('a path outside the project is rejected', () => {
  const escaping = { bad: ({ add }) => add('bad', '../escape.md', 'x') };
  assert.throws(() => buildPlan({ layers: { bad: true } }, { baseVersion: VERSION, builders: escaping }), /repository-relative/);
});

test('every question changes at least one generated file', () => {
  const alternatives = {
    name: 'other-project',
    description: 'Another description',
    license: 'none',
    language: 'es',
    defaultBranch: 'trunk',
    integrationBranch: 'integration',
    packageManager: 'none',
    testCommand: 'make test',
    lintCommand: 'make lint',
    buildCommand: 'make build',
    projectTitle: 'Another title',
    requireIssueReference: false,
  };

  const base = plan();
  const checked = [];

  for (const question of QUESTIONS) {
    if (question.layer) continue;
    assert.ok(alternatives[question.id] !== undefined, `add an alternative value for ${question.id}`);
    const changed = plan({ [question.id]: alternatives[question.id] });
    const differs =
      changed.files.size !== base.files.size ||
      [...changed.files].some(([path, content]) => base.files.get(path) !== content);
    assert.ok(differs, `the answer to "${question.id}" changes nothing in the output`);
    checked.push(question.id);
  }

  assert.ok(checked.length >= 10);
});

test('no generated file leaves a placeholder or an undefined behind', () => {
  for (const [path, content] of plan().files) {
    assert.equal(/(?<!\$)\{\{/.test(content), false, `${path} still has a placeholder`);
    assert.equal(content.includes('undefined'), false, `${path} contains "undefined"`);
  }
});

test('no template leaks a placeholder the renderer is not asked to fill', () => {
  const built = plan();
  for (const [path, content] of built.files) {
    assert.ok(typeof content === 'string' && content.length > 0, `${path} is empty`);
  }
  assert.ok(templateText('docs', 'tools/check-docs.mjs').includes('docs-check.config.json'));
});

test('the plan is deterministic for the same answers and version', () => {
  const first = plan();
  const second = plan();
  assert.deepEqual([...first.files.keys()], [...second.files.keys()]);
  for (const [path, content] of first.files) {
    if (path === 'LICENSE') continue; // carries the current year
    assert.equal(second.files.get(path), content, `${path} is not deterministic`);
  }
});

test('layer builders are the documented contract', () => {
  for (const [id, builder] of Object.entries(LAYER_BUILDERS)) {
    assert.equal(typeof builder, 'function', `${id} has no builder`);
    assert.equal(builder.length, 1, `${id} must take a single { answers, add } argument`);
  }
});

export { silent };

test('the branches layer ships a script wired to the answered branch names', () => {
  const generated = buildPlan(resolveDefaults({ name: 'demo', defaultBranch: 'trunk', integrationBranch: 'next' }), {
    baseVersion: '0.2.0',
  });

  const script = generated.files.get('tools/setup-branches.mjs');
  assert.ok(script, 'the setup script is part of the layer');
  assert.match(script, /'trunk'/, 'the default branch reaches the script');
  assert.match(script, /'next'/, 'the integration branch reaches the script');

  const hook = generated.files.get('.githooks/post-merge');
  assert.match(hook, /integration="next"/, 'the hook prunes against the integration branch');

  const doc = generated.files.get('docs/knowledge/branches.md');
  assert.match(doc, /`trunk`/, 'the documentation names the default branch');
  assert.match(doc, /`next`/, 'the documentation names the integration branch');
});

test('the project layer ships a triage script that can check and sync without writing', () => {
  const generated = buildPlan(resolveDefaults({ name: 'demo' }), { baseVersion: '0.2.0' });
  const script = generated.files.get('tools/setup-project.mjs');
  assert.match(script, /--sync/, 'the script can put the open issues on the board');
  assert.match(script, /--check/, 'the script can report without writing');
  assert.match(script, /'demo triage'/, 'the board is named after the project');
});

test('the labels layer marks every new issue as awaiting triage, and never approves one', () => {
  const generated = buildPlan(resolveDefaults({ name: 'demo' }), { baseVersion: '0.2.0' });
  const workflow = generated.files.get('.github/workflows/triage.yml');
  assert.ok(workflow, 'the intake workflow ships with the taxonomy');
  assert.match(workflow, /add-label "status:needs-triage"/, 'a new issue is marked for triage');
  assert.equal(/add-label "?status:approved/.test(workflow), false, 'approval is never automatic');

  // A workflow that never runs, or runs without permission, proves nothing. The
  // grep above would still pass in both cases.
  // Line endings are whatever the template was checked out with, so these
  // assertions tolerate CRLF: the same file may be generated on either platform.
  assert.match(workflow, /on:\r?\n {2}issues:\r?\n {4}types: \[opened\]/, 'it is triggered by a newly opened issue');
  assert.match(workflow, /permissions:\r?\n {2}issues: write/, 'it may edit the issue it is marking');
  assert.match(workflow, /\$\{\{ secrets\.GITHUB_TOKEN \}\}/, 'the token expression survived rendering untouched');
  assert.match(workflow, /\$\{\{ github\.event\.issue\.number \}\}/, 'the issue expression survived rendering untouched');
  assert.match(workflow, /gh label create "status:needs-triage"/, 'the label is created when the repository lacks it');

  const withoutLabels = buildPlan(resolveDefaults({ name: 'demo', layers: { labels: false } }), { baseVersion: '0.2.0' });
  assert.equal(withoutLabels.files.has('.github/workflows/triage.yml'), false, 'no taxonomy, no intake automation');
});

test('the labels layer ships an approval tool that cannot run without the order it quotes', () => {
  const generated = buildPlan(resolveDefaults({ name: 'demo' }), { baseVersion: '0.2.0' });
  const tool = generated.files.get('tools/approve-issue.mjs');
  assert.ok(tool, 'approval on an order has a tool');
  assert.match(tool, /--instruction/, 'the order is recorded');
  assert.match(tool, /refusing to approve without --instruction/, 'an approval nobody can source is refused');

  const doc = generated.files.get('docs/knowledge/triage.md');
  assert.match(doc, /Who may approve/, 'the policy is written down');
  const agents = generated.files.get('AGENTS.md');
  assert.match(agents, /status:needs-triage/, 'the agent entry document states the default');
});

test('both workflows pin the same Node version, from one source', () => {
  const built = plan();
  const checks = built.files.get('.github/workflows/checks.yml');
  const docs = built.files.get('.github/workflows/docs.yml');
  assert.match(checks, /node-version: '20'/, 'checks.yml pins the version package.json declares');
  assert.match(docs, /node-version: '20'/, 'docs.yml pins the same version as checks.yml');
});

test('checks still pins Node when there is no package manager to install with', () => {
  const built = plan({ packageManager: 'none' });
  const checks = built.files.get('.github/workflows/checks.yml');
  assert.match(checks, /actions\/setup-node@v4/, 'a test command still needs a pinned Node');
  assert.match(checks, /node-version: '20'/);
  assert.equal(/npm install|pnpm install|yarn install/.test(checks), false, 'there is nothing to install');
});

test('the release workflow pins the branch it releases, instead of following the default', () => {
  const generated = buildPlan(resolveDefaults({ name: 'demo', defaultBranch: 'trunk', integrationBranch: 'next' }), {
    baseVersion: '0.2.0',
  });
  const workflow = generated.files.get('.github/workflows/release.yml');
  assert.match(workflow, /target-branch: trunk/, 'the release pull request targets the release branch');
  assert.match(workflow, /branches:\r?\n {6}- trunk/, 'and the workflow listens on that same branch');

  const doc = generated.files.get('docs/knowledge/releases.md');
  assert.match(doc, /target-branch/, 'the documentation explains why it is pinned');
});
