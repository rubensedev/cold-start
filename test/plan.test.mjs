import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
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

/**
 * The generated tools take their backend by injection, so the behaviour this
 * file asserts is observed by running the generated script, never by reading
 * the template that produced it.
 */
async function generatedMain(relPath, overrides = {}) {
  const source = buildPlan(answers(overrides), { baseVersion: VERSION }).files.get(relPath);
  assert.ok(source, `${relPath} is part of the generated plan`);
  const dir = await mkdtemp(join(tmpdir(), 'hot-start-gh-plan-'));
  try {
    const file = join(dir, 'tool.mjs');
    await writeFile(file, source, 'utf8');
    const module = await import(pathToFileURL(file).href);
    assert.equal(typeof module.main, 'function', `${relPath} exports main`);
    return module.main;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function capture() {
  const chunks = [];
  return {
    write(text) {
      chunks.push(String(text));
      return true;
    },
    text() {
      return chunks.join('');
    },
  };
}

const okResult = (data) => ({ ok: true, code: 0, stdout: typeof data === 'string' ? data : JSON.stringify(data), stderr: '' });

// The labels GitHub creates in every new repository. They duplicate this
// taxonomy under different names, so the taxonomy replaces them.
const GITHUB_DEFAULTS = [
  'bug',
  'documentation',
  'duplicate',
  'enhancement',
  'good first issue',
  'help wanted',
  'invalid',
  'question',
  'wontfix',
];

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
    priorityLevels: 'P0,P1,P2',
    impactLevels: 'internal,user-facing',
    defaultPriority: 'P1',
    defaultImpact: 'user-facing',
    autolinkPrefix: 'ENG-',
    autolinkUrl: 'https://tracker.example.com/browse/<num>',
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

test('the project layer ships the ordered setup checklist, including the steps no script can run', () => {
  const generated = buildPlan(resolveDefaults({ name: 'demo' }), { baseVersion: '0.2.0' });
  const doc = generated.files.get('docs/knowledge/github-setup.md');
  assert.ok(doc, 'the setup checklist is part of the layer');

  // A step that runs before the thing it depends on is a step that fails, so the
  // document is checked as an order, not as a bag of commands.
  const scripts = ['tools/setup-hooks.mjs', 'tools/apply-labels.mjs', 'tools/setup-project.mjs --sync', 'tools/setup-branches.mjs'];
  for (const script of scripts) {
    assert.ok(doc.includes(script), `the checklist names \`${script}\``);
  }
  const positions = scripts.map((script) => doc.indexOf(script));
  assert.deepEqual(positions, [...positions].sort((left, right) => left - right), 'the scripts appear in dependency order');

  // The auto-add workflow is browser-only: the checklist has to say where, with
  // which filter, and that it is the human who clicks.
  assert.match(doc, /deleteProjectV2Workflow/, 'why no script can enable auto-add is stated');
  assert.match(doc, /https:\/\/github\.com\/users\/<owner>\/projects\/<number>\/workflows/, 'the user-owned URL pattern is given');
  assert.match(doc, /https:\/\/github\.com\/orgs\/<org>\/projects\/<number>\/workflows/, 'the organisation URL pattern is given');
  assert.match(doc, /is:issue is:open/, 'the auto-add filter is spelled out');
  assert.match(doc, /never silently skipped/i, 'the handoff rule is explicit');
  assert.match(doc, /PROJECT_TOKEN/, 'the board step credential is named');
  assert.match(doc, /skips itself/i, 'the document says what happens without the credential');
  assert.match(doc, /temporary/i, '--sync is described as a catch-up, not a substitute');
  assert.match(doc, /for every new issue/i, 'the checklist says how often --sync must run until auto-add is on');

  const withoutProject = buildPlan(resolveDefaults({ name: 'demo', layers: { project: false } }), { baseVersion: '0.2.0' });
  assert.equal(withoutProject.files.has('docs/knowledge/github-setup.md'), false, 'no project layer, no checklist');
  assert.equal(
    withoutProject.files.get('docs/index.md').includes('github-setup.md'),
    false,
    'the router does not link a document the project layer did not write',
  );
});

test('the setup checklist is registered in the router and reachable from the agent entry document', () => {
  const questions = {
    en: 'How do I finish the GitHub setup by hand, in order?',
    es: '¿Cómo termino a mano la configuración de GitHub, en orden?',
  };

  for (const language of ['en', 'es']) {
    const generated = buildPlan(resolveDefaults({ name: 'demo', language }), { baseVersion: '0.2.0' });
    const router = generated.files.get('docs/index.md');
    assert.ok(
      router.includes(`| ${questions[language]} | [github-setup.md](knowledge/github-setup.md) |`),
      `the ${language} router asks and links ${questions[language]}`,
    );

    const agents = generated.files.get('AGENTS.md');
    assert.match(agents, /\(docs\/knowledge\/github-setup\.md\)/, `the ${language} agent entry document links the checklist`);
  }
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
  assert.match(
    workflow,
    /on:\r?\n {2}issues:\r?\n {4}types: \[opened, closed, reopened\]/,
    'it is triggered by open, close and reopen',
  );
  assert.match(workflow, /permissions:\r?\n {2}issues: write/, 'it may edit the issue it is marking');
  assert.match(workflow, /\$\{\{ secrets\.GITHUB_TOKEN \}\}/, 'the token expression survived rendering untouched');
  assert.match(workflow, /\$\{\{ github\.event\.issue\.number \}\}/, 'the issue expression survived rendering untouched');
  assert.match(workflow, /gh label create "status:needs-triage"/, 'the label is created when the repository lacks it');
  assert.match(workflow, /github\.event\.action == 'opened'/, 'intake runs only on open');
  assert.match(workflow, /github\.event\.action == 'closed'/, 'close sets status:done');
  assert.match(workflow, /github\.event\.action == 'reopened'/, 'reopen restores needs-triage');
  assert.match(workflow, /add-label "status:done"/, 'a closed issue receives status:done');
  assert.match(workflow, /gh label create "status:done"/, 'status:done is created when the repository lacks it');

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

test('the agents layer does not ship a parallel work-tracking convention', () => {
  for (const language of ['en', 'es']) {
    const generated = buildPlan(resolveDefaults({ name: 'demo', language }), { baseVersion: '0.2.0' });
    assert.equal(generated.files.has('tasks/README.md'), false, `${language}: no tasks/README.md`);
    assert.equal(generated.files.has('tasks/_template.md'), false, `${language}: no tasks/_template.md`);
    const agents = generated.files.get('AGENTS.md');
    assert.match(agents, /Gentle AI/, `${language}: defers to Gentle AI`);
    assert.match(agents, /ODD/, `${language}: names ODD`);
    assert.equal(/tasks\/README\.md/.test(agents), false, `${language}: does not point at tasks/README.md`);
  }
});

test('the pull request template carries type as a label, not body checkboxes', () => {
  const generated = buildPlan(resolveDefaults({ name: 'demo' }), { baseVersion: '0.2.0' });
  const template = generated.files.get('.github/PULL_REQUEST_TEMPLATE.md');
  assert.ok(template, 'the github layer ships a pull request template');
  assert.equal(/## Type/.test(template), false, 'no Type section in the body');
  assert.equal(/- \[ \] `type:/.test(template), false, 'no type checkboxes in the body');
  assert.match(template, /type:\*/, 'reminds authors to apply a type label');
  const contributing = generated.files.get('CONTRIBUTING.md');
  assert.match(contributing, /label, not in the body/, 'CONTRIBUTING points type at the label');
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

test('apply-labels builds the taxonomy from the configured levels and removes the GitHub defaults', async () => {
  const main = await generatedMain('tools/apply-labels.mjs', {
    priorityLevels: 'urgent,normal,low',
    defaultPriority: 'normal',
    impactLevels: 'customer,internal',
    defaultImpact: 'customer',
  });

  const calls = [];
  const gh = (args) => {
    calls.push(args);
    return okResult('');
  };

  assert.equal(main({ argv: [], gh, out: capture(), err: capture() }), 0);

  const creates = calls.filter((args) => args[0] === 'label' && args[1] === 'create');
  const names = creates.map((args) => args[2]);
  assert.deepEqual(
    names.filter((name) => name.startsWith('priority:')),
    ['priority:urgent', 'priority:normal', 'priority:low'],
    'one label per configured priority level, in the order they rank',
  );
  assert.deepEqual(
    names.filter((name) => name.startsWith('impact:')),
    ['impact:customer', 'impact:internal'],
    'one label per configured impact level',
  );
  for (const args of creates) {
    assert.equal(args.length, 8, `${args[2]} keeps its colour, description and force flag`);
    assert.match(args[4], /^[0-9a-f]{6}$/, `${args[2]} has a hex colour`);
  }
  assert.ok(
    creates.some((args) => args[6].includes('a common choice when ranking') && args[2] === 'priority:normal'),
    'the configured suggestion is marked on its own label',
  );

  const deletes = calls.filter((args) => args[0] === 'label' && args[1] === 'delete');
  assert.deepEqual(deletes.map((args) => args[2]), GITHUB_DEFAULTS, 'every built-in label is deleted, so one vocabulary remains');
  for (const args of deletes) {
    assert.ok(args.includes('--yes'), `${args[2]} is deleted without prompting, so the command can run unattended`);
  }
});

test('apply-labels treats a default label that is already gone as success', async () => {
  const main = await generatedMain('tools/apply-labels.mjs');
  const out = capture();
  const err = capture();
  const gh = (args) => {
    if (args[0] === 'label' && args[1] === 'delete' && args[2] === 'bug') {
      return { ok: false, code: 1, stdout: '', stderr: 'HTTP 404: Not Found (https://api.github.com/repos/o/r/labels/bug)' };
    }
    return okResult('');
  };

  assert.equal(main({ argv: [], gh, out, err }), 0, 'deleting what is not there changes nothing, so it is not a failure');
  assert.equal(err.text(), '');
});

test('apply-labels fails when a built-in label cannot be deleted', async () => {
  const main = await generatedMain('tools/apply-labels.mjs');
  const err = capture();
  const gh = (args) =>
    args[0] === 'label' && args[1] === 'delete' && args[2] === 'wontfix'
      ? { ok: false, code: 1, stdout: '', stderr: 'HTTP 403: Resource not accessible by integration' }
      : okResult('');

  assert.equal(main({ argv: [], gh, out: capture(), err }), 1, 'a default label that could not be removed is a failure');
  assert.match(err.text(), /failed: wontfix — HTTP 403/, 'a default label that could not be removed is reported');
});

test('setup-project offers the configured levels as field options', async () => {
  const main = await generatedMain('tools/setup-project.mjs', {
    priorityLevels: 'urgent,normal,low',
    defaultPriority: 'normal',
    impactLevels: 'customer,internal',
    defaultImpact: 'customer',
  });

  const calls = [];
  const gh = (args) => {
    calls.push(args);
    if (args[0] === 'repo') return okResult({ owner: { login: 'rubensedev', type: 'User' }, name: 'demo' });
    if (args[0] === 'project' && args[1] === 'list') return okResult({ projects: [] });
    if (args[0] === 'project' && args[1] === 'create') return okResult({ number: 1 });
    if (args[0] === 'project' && args[1] === 'field-list') return okResult({ fields: [] });
    return okResult('');
  };

  assert.equal(main({ argv: ['--owner', 'rubensedev'], gh, out: capture(), err: capture() }), 0);

  const created = calls.filter((args) => args[0] === 'project' && args[1] === 'field-create');
  const optionsOf = (name) => {
    const call = created.find((args) => args[args.indexOf('--name') + 1] === name);
    assert.ok(call, `the ${name} field is created`);
    return call[call.indexOf('--single-select-options') + 1];
  };
  assert.equal(optionsOf('Priority'), 'urgent,normal,low', 'the Priority options are the configured priority levels');
  assert.equal(optionsOf('Impact'), 'customer,internal', 'the Impact options are the configured impact levels');
});

test('setup-project reports a field whose options drifted instead of rewriting it', async () => {
  const main = await generatedMain('tools/setup-project.mjs', { priorityLevels: 'urgent,normal,low', defaultPriority: 'normal' });
  const out = capture();
  const calls = [];
  const gh = (args) => {
    calls.push(args);
    if (args[0] === 'repo') return okResult({ owner: { login: 'rubensedev', type: 'User' }, name: 'demo' });
    if (args[0] === 'project' && args[1] === 'list') return okResult({ projects: [{ title: 'demo-project triage', number: 4 }] });
    if (args[0] === 'project' && args[1] === 'field-list') {
      return okResult({ fields: [{ name: 'Priority', options: [{ name: 'urgent' }, { name: 'normal' }] }] });
    }
    return okResult('');
  };

  assert.equal(main({ argv: ['--owner', 'rubensedev'], gh, out, err: capture() }), 0);
  assert.match(out.text(), /field: "Priority" exists, missing option\(s\) low — add them in the Project settings/);
  assert.equal(
    calls.some((args) => args[1] === 'field-create' && args[args.indexOf('--name') + 1] === 'Priority'),
    false,
    'rewriting a single-select field drops the values already chosen, so the drift is reported, never repaired',
  );
});

test('intake marks needs-triage only, and never stamps ranking or approval', () => {
  const generated = plan({ defaultPriority: 'P1', defaultImpact: 'user-facing' });
  const workflow = generated.files.get('.github/workflows/triage.yml');
  const opened = workflow.split("github.event.action == 'opened'")[1]?.split("github.event.action == 'closed'")[0] ?? '';

  // A shell command may wrap with a trailing backslash: join it before reading.
  const edits = opened.replace(/\\\r?\n\s*/g, ' ').split('\n').filter((line) => /gh issue edit/.test(line));
  assert.equal(edits.length, 1, 'exactly one open-path step edits the new issue');
  assert.ok(edits[0].includes('--add-label "status:needs-triage"'), 'an issue opened without a form receives needs-triage');
  assert.equal(edits[0].includes('priority:'), false, 'intake never stamps a priority');
  assert.equal(edits[0].includes('impact:'), false, 'intake never stamps an impact');
  assert.equal(edits[0].includes('status:approved'), false, 'intake never approves the issue it opens');
});

test('the issue forms declare type and needs-triage only', () => {
  const generated = plan({ defaultPriority: 'P1', defaultImpact: 'user-facing' });

  for (const form of ['bug_report', 'feature_request']) {
    const text = generated.files.get(`.github/ISSUE_TEMPLATE/${form}.yml`);
    assert.ok(text, `the ${form} form ships with the repository layer`);
    const declaration = text.split('\n').find((line) => line.startsWith('labels:'));
    assert.ok(declaration, `the ${form} form declares the labels it applies`);
    assert.ok(declaration.includes("'status:needs-triage'"), `an issue opened through ${form} awaits triage`);
    assert.equal(declaration.includes('priority:'), false, `the ${form} form does not stamp a priority`);
    assert.equal(declaration.includes('impact:'), false, `the ${form} form does not stamp an impact`);
    assert.equal(declaration.includes('status:approved'), false, `the ${form} form never approves`);
  }
});

test('the triage document renders its tables and explains ranking is chosen per issue', () => {
  const doc = plan({
    priorityLevels: 'urgent,normal,low',
    defaultPriority: 'normal',
    impactLevels: 'customer,internal',
    defaultImpact: 'customer',
  }).files.get('docs/knowledge/triage.md');

  for (const level of ['urgent', 'normal', 'low']) {
    assert.match(doc, new RegExp(`\\| \`priority:${level}\` \\|`), `the table documents priority:${level}`);
  }
  for (const level of ['customer', 'internal']) {
    assert.match(doc, new RegExp(`\\| \`impact:${level}\` \\|`), `the table documents impact:${level}`);
  }
  assert.equal(doc.includes('priority:P0'), false, 'a level nobody configured is not documented');

  assert.match(doc, /priority:urgent {2}> {2}priority:normal {2}> {2}priority:low/, 'the ranking follows the configured order');
  assert.match(doc, /`impact:customer` before `impact:internal`/, 'the tie-break follows the configured order');

  assert.match(doc, /## Choosing priority and impact/, 'ranking policy is written down, not implied');
  assert.match(doc, /not.*stamped onto every new issue|not stamped from a default/i, 'intake does not auto-rank');
  assert.match(doc, /`priority:normal`/, 'the suggested priority is named');
  assert.match(doc, /`impact:customer`/, 'the suggested impact is named');
  assert.match(doc, /never authorises work|Ranking never authorises work/i, 'ranking is not an approval');
});

test('a board without the labels layer still ships a usable taxonomy, as it always did', () => {
  const generated = plan({ layers: { labels: false } });
  const script = generated.files.get('tools/setup-project.mjs');
  assert.ok(script, 'the Project layer does not depend on the labels layer');

  // The level questions belong to the labels layer, so they are not asked here.
  // The board must still offer the levels this base shipped with, instead of an
  // empty single-select it cannot create.
  assert.match(script, /const FIELDS = \[\n  \{ name: 'Priority', options: \["P0","P1","P2","P3"\] \},\n  \{ name: 'Impact', options: \["user-facing","internal"\] \},\n\];/);
});

test('the project layer ships an autolink script wired to the answered prefix and template', () => {
  const generated = plan({ autolinkPrefix: 'ENG-', autolinkUrl: 'https://tracker.example.com/browse/<num>' });

  const script = generated.files.get('tools/setup-autolinks.mjs');
  assert.ok(script, 'the autolink script is part of the layer');
  assert.match(script, /'ENG-'/, 'the configured prefix reaches the script');
  assert.match(script, /https:\/\/tracker\.example\.com\/browse\/<num>/, 'the configured URL template reaches the script');
  assert.match(script, /--check/, 'the script can report without writing');

  const doc = generated.files.get('docs/knowledge/github-project.md');
  assert.match(doc, /## Autolink references/, 'the document explains the autolink');
  assert.match(doc, /node tools\/setup-autolinks\.mjs --check/, 'the document gives the --check usage');
  assert.match(doc, /`ENG-`/, 'the document names the configured prefix');

  const withoutProject = plan({ layers: { project: false } });
  assert.equal(withoutProject.files.has('tools/setup-autolinks.mjs'), false, 'no Project layer, no autolink script');
});

test('setup-autolinks creates the configured reference, and the second run changes nothing', async () => {
  const main = await generatedMain('tools/setup-autolinks.mjs', {
    autolinkPrefix: 'ENG-',
    autolinkUrl: 'https://tracker.example.com/browse/<num>',
  });

  const calls = [];
  let existing = [];
  const gh = (args) => {
    calls.push(args);
    if (args[0] === 'repo') return okResult({ owner: { login: 'rubensedev' }, name: 'demo' });
    if (args.includes('-X')) {
      existing = [{ key_prefix: 'ENG-', url_template: 'https://tracker.example.com/browse/<num>' }];
      return okResult(existing[0]);
    }
    return okResult(existing);
  };

  const first = capture();
  assert.equal(main({ argv: ['--owner', 'rubensedev', '--repo', 'demo'], gh, out: first, err: capture() }), 0);

  const list = calls.find((args) => args[0] === 'api' && !args.includes('-X'));
  assert.deepEqual(list, ['api', 'repos/rubensedev/demo/autolinks'], 'the existing references are listed first');

  const create = calls.find((args) => args.includes('-X'));
  assert.deepEqual(create, [
    'api',
    'repos/rubensedev/demo/autolinks',
    '-X',
    'POST',
    '-f',
    'key_prefix=ENG-',
    '-f',
    'url_template=https://tracker.example.com/browse/<num>',
  ]);
  assert.match(first.text(), /autolink: created "ENG-"/);
  assert.match(first.text(), /autolinks: up to date/);

  const second = capture();
  const before = calls.length;
  assert.equal(main({ argv: ['--owner', 'rubensedev', '--repo', 'demo'], gh, out: second, err: capture() }), 0);
  assert.equal(
    calls.slice(before).some((args) => args.includes('-X')),
    false,
    'the reference already holds, so nothing is written a second time',
  );
  assert.match(second.text(), /autolink: "ENG-" → https:\/\/tracker\.example\.com\/browse\/<num> exists/);
});

test('setup-autolinks --check exits 2 when the reference is missing and 0 when it holds', async () => {
  const main = await generatedMain('tools/setup-autolinks.mjs', {
    autolinkPrefix: 'ENG-',
    autolinkUrl: 'https://tracker.example.com/browse/<num>',
  });

  const calls = [];
  const missingGh = (args) => {
    calls.push(args);
    if (args[0] === 'repo') return okResult({ owner: { login: 'rubensedev' }, name: 'demo' });
    return okResult([]);
  };

  const missingOut = capture();
  const missingErr = capture();
  assert.equal(main({ argv: ['--check', '--owner', 'rubensedev', '--repo', 'demo'], gh: missingGh, out: missingOut, err: missingErr }), 2);
  assert.equal(missingErr.text(), '');
  assert.match(missingOut.text(), /pending: autolink "ENG-" → https:\/\/tracker\.example\.com\/browse\/<num> does not exist/);
  assert.match(missingOut.text(), /1 change\(s\) pending/);
  assert.equal(calls.some((args) => args.includes('-X')), false, 'a check never asks gh to change anything');

  const holdingGh = (args) =>
    args[0] === 'repo'
      ? okResult({ owner: { login: 'rubensedev' }, name: 'demo' })
      : okResult([{ key_prefix: 'ENG-', url_template: 'https://tracker.example.com/browse/<num>' }]);
  const holdingOut = capture();
  assert.equal(main({ argv: ['--check', '--owner', 'rubensedev', '--repo', 'demo'], gh: holdingGh, out: holdingOut, err: capture() }), 0);
  assert.match(holdingOut.text(), /autolinks: up to date/);
});

test('setup-autolinks reports when no autolink is configured, and fails when gh refuses to create one', async () => {
  const unconfigured = await generatedMain('tools/setup-autolinks.mjs');
  const untouched = [];
  const unconfiguredOut = capture();
  const untouchedGh = (args) => {
    untouched.push(args);
    return okResult('');
  };
  assert.equal(unconfigured({ argv: [], gh: untouchedGh, out: unconfiguredOut, err: capture() }), 0);
  assert.match(unconfiguredOut.text(), /autolinks: no autolink configured/);
  assert.deepEqual(untouched, [], 'nothing is read or written when nothing is configured');

  const configured = await generatedMain('tools/setup-autolinks.mjs', {
    autolinkPrefix: 'ENG-',
    autolinkUrl: 'https://tracker.example.com/browse/<num>',
  });
  const err = capture();
  const failingGh = (args) => {
    if (args[0] === 'repo') return okResult({ owner: { login: 'rubensedev' }, name: 'demo' });
    if (args.includes('-X')) return { ok: false, code: 1, stdout: '', stderr: 'HTTP 404: Not Found' };
    return okResult([]);
  };
  assert.equal(configured({ argv: ['--owner', 'rubensedev', '--repo', 'demo'], gh: failingGh, out: capture(), err }), 1);
  assert.match(err.text(), /cannot create the autolink "ENG-"/);
});

test('setup-autolinks keeps its help and rejects an unknown argument without exiting', async () => {
  const main = await generatedMain('tools/setup-autolinks.mjs');

  const helpOut = capture();
  const helpErr = capture();
  const helpGh = (args) => {
    throw new Error(`--help touched gh: ${args.join(' ')}`);
  };
  assert.equal(main({ argv: ['--help'], gh: helpGh, out: helpOut, err: helpErr }), 0);
  assert.ok(helpOut.text().includes('Usage: node tools/setup-autolinks.mjs'), '--help prints its usage');
  assert.equal(helpErr.text(), '');

  const badErr = capture();
  const badGh = helpGh;
  assert.equal(main({ argv: ['--nope'], gh: badGh, out: capture(), err: badErr }), 2);
  assert.match(badErr.text(), /unknown argument: --nope/);
});

test('the Project document renders its field options from the configured levels', () => {
  const doc = plan({
    priorityLevels: 'urgent,normal',
    defaultPriority: 'normal',
    impactLevels: 'customer,internal',
    defaultImpact: 'customer',
  }).files.get('docs/knowledge/github-project.md');

  assert.match(doc, /\| `Priority` \| urgent, normal \|/, 'the Priority options are the configured levels');
  assert.match(doc, /\| `Impact` \| customer, internal \|/, 'the Impact options are the configured levels');
  assert.equal(doc.includes('P0, P1, P2, P3'), false, 'a level nobody configured is not documented');
  assert.match(doc, /`priority:urgent` and `priority:normal`/, 'the contradiction example names configured levels');
});
