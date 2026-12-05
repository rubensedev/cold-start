/**
 * The questionnaire. Every question must change at least one generated file,
 * and that mapping is asserted in test/questions.test.mjs: a question whose
 * answer changes nothing is a question that should not be asked.
 */

const NAME = /^[a-z0-9][a-z0-9._-]*$/;

export const LAYERS = [
  { id: 'docs', prompt: 'Documentation system: knowledge router, ADRs and a checker that runs in CI' },
  { id: 'agents', prompt: 'Agent layer: entry document, skills convention and work-tracking convention' },
  { id: 'github', prompt: 'GitHub layer: issue forms and pull request template' },
  { id: 'labels', prompt: 'Label taxonomy: type, status, priority and impact' },
  { id: 'project', prompt: 'GitHub Project: priority and impact fields, set up by script' },
  { id: 'branches', prompt: 'Branching model: integration branch, protection and merged-branch cleanup' },
  { id: 'ci', prompt: 'Continuous integration: checks workflow' },
  { id: 'hooks', prompt: 'Git hooks: commit message validation, pre-push checks, post-merge cleanup' },
  { id: 'release', prompt: 'Releases: semantic versioning, changelog, tags and GitHub Releases' },
];

export const QUESTIONS = [
  {
    id: 'name',
    flag: 'name',
    type: 'text',
    prompt: 'Project name (package name, lowercase, no spaces)',
    validate: (value) => (NAME.test(value) ? null : 'use lowercase letters, digits, dots, dashes or underscores'),
  },
  {
    id: 'description',
    flag: 'description',
    type: 'text',
    prompt: 'One-line description',
    default: '',
  },
  {
    id: 'license',
    flag: 'license',
    type: 'select',
    prompt: 'Licence',
    choices: ['MIT', 'none'],
    default: 'MIT',
  },
  {
    id: 'language',
    flag: 'language',
    type: 'select',
    prompt: 'Language of the documentation corpus',
    choices: ['en', 'es'],
    default: 'en',
  },
  {
    id: 'defaultBranch',
    flag: 'default-branch',
    type: 'text',
    prompt: 'Default branch',
    default: 'main',
    validate: (value) => (value.trim() ? null : 'a default branch is required'),
  },
  {
    id: 'integrationBranch',
    flag: 'integration-branch',
    type: 'text',
    prompt: 'Integration branch (empty to use the default branch)',
    default: 'develop',
  },
  {
    id: 'packageManager',
    flag: 'package-manager',
    type: 'select',
    prompt: 'Package manager',
    choices: ['npm', 'pnpm', 'yarn', 'none'],
    default: 'npm',
  },
  {
    id: 'testCommand',
    flag: 'test-command',
    type: 'text',
    prompt: 'Command that runs the tests (empty to skip)',
    default: '',
  },
  {
    id: 'lintCommand',
    flag: 'lint-command',
    type: 'text',
    prompt: 'Command that lints (empty to skip)',
    default: '',
  },
  {
    id: 'buildCommand',
    flag: 'build-command',
    type: 'text',
    prompt: 'Command that builds (empty to skip)',
    default: '',
  },
  // The layers come before the questions that depend on them: asking for a
  // Project title before asking whether the user wants a Project at all is a
  // question with a wrong premise.
  ...LAYERS.map((layer) => ({
    id: `layer:${layer.id}`,
    flag: `layer-${layer.id}`,
    layer: layer.id,
    type: 'confirm',
    prompt: layer.prompt,
    default: true,
  })),
  {
    id: 'requireIssueReference',
    flag: 'require-issue',
    type: 'confirm',
    prompt: 'Require the issue reference in every commit subject',
    default: true,
    when: (answers) => answers.layers?.hooks === true,
  },
  {
    id: 'projectTitle',
    flag: 'project-title',
    type: 'text',
    prompt: 'GitHub Project title',
    default: (answers) => `${answers.name} triage`,
    when: (answers) => answers.layers?.project === true,
  },
];

export function layerDefaults() {
  return Object.fromEntries(LAYERS.map((layer) => [layer.id, true]));
}

export function visibleQuestions(answers) {
  return QUESTIONS.filter((question) => (typeof question.when === 'function' ? question.when(answers) : true));
}

/**
 * Fill defaults for everything not supplied, so `--yes` and a config file
 * both produce a complete answer set.
 */
export function resolveDefaults(answers = {}) {
  const resolved = { ...answers };
  if (!resolved.layers) {
    resolved.layers = layerDefaults();
  } else {
    resolved.layers = { ...layerDefaults(), ...resolved.layers };
  }
  for (let pass = 0; pass < 3; pass += 1) {
    for (const question of visibleQuestions(resolved)) {
      if (resolved[question.id] !== undefined) continue;
      const fallback = typeof question.default === 'function' ? question.default(resolved) : question.default;
      if (fallback === undefined) continue;
      resolved[question.id] = fallback;
    }
  }
  return resolved;
}

/**
 * Walk the questionnaire in order, asking only what the caller did not already
 * answer. The asker is injected so the flow is testable without a terminal:
 * `ask(question, currentValue)` resolves to the answer for that question.
 *
 * A question can reveal another one (the Project title only exists when the
 * Project layer is on), so the walk repeats until a pass asks nothing new.
 */
export async function askAnswers({ given = {}, defaults = {}, ask }) {
  const resolved = resolveDefaults({ ...defaults, ...given });
  const answered = new Set(Object.keys(given).filter((key) => given[key] !== undefined && key !== 'layers'));
  for (const [layer, value] of Object.entries(given.layers ?? {})) {
    if (value !== undefined) answered.add(`layer:${layer}`);
  }

  for (;;) {
    let askedSomething = false;
    for (const question of QUESTIONS) {
      // Visibility is evaluated as the walk advances, not snapshotted at the
      // start: turning a layer off must remove its questions from this run.
      const visible = typeof question.when === 'function' ? question.when(resolved) : true;
      if (!visible || answered.has(question.id)) continue;
      const current = resolved[question.id];
      const value = await ask(question, current);
      answered.add(question.id);
      if (value === undefined) continue;
      resolved[question.id] = value;
      if (question.layer) {
        resolved.layers = { ...resolved.layers, [question.layer]: value };
      }
      askedSomething = true;
    }
    if (!askedSomething) break;
  }

  return resolved;
}

/**
 * A command such as `npm test` asks the package manager to run a script, and a
 * script only exists where a package.json defines it. A fresh scaffold writes
 * no package.json, so this is where that incoherence is caught — here, with an
 * actionable message — instead of in a red pipeline on the first push.
 */
const PACKAGE_MANAGERS = new Set(['npm', 'pnpm', 'yarn']);

// Words that are package-manager subcommands rather than script names.
const BUILT_IN = new Set([
  'install', 'i', 'ci', 'add', 'remove', 'rm', 'update', 'up', 'upgrade', 'audit', 'publish',
  'pack', 'version', 'help', 'dlx', 'exec', 'why', 'list', 'ls', 'outdated', 'link', 'unlink',
  'prune', 'rebuild', 'run-script', 'create', 'set', 'config', 'store', 'workspace',
]);

export function scriptInvocation(command) {
  const match = String(command ?? '').trim().match(/^(\S+)\s+(?:run\s+)?([a-z][\w:.-]*)$/);
  if (!match) return null;
  const [, manager, word] = match;
  if (!PACKAGE_MANAGERS.has(manager) || BUILT_IN.has(word)) return null;
  return { manager, script: word };
}

export function unrunnableCommands(answers, { hasPackageJson }) {
  if (hasPackageJson) return [];
  return ['testCommand', 'lintCommand', 'buildCommand']
    .map((id) => ({ id, value: answers[id], invocation: scriptInvocation(answers[id]) }))
    .filter((entry) => entry.invocation)
    .map((entry) => `${entry.id} "${entry.value}" asks ${entry.invocation.manager} to run the script "${entry.invocation.script}"`);
}

export function validateAnswers(answers) {
  const problems = [];
  for (const question of visibleQuestions(answers)) {
    const value = answers[question.id];
    if (value === undefined || value === null || value === '') {
      if (question.id === 'name') problems.push('a project name is required');
      continue;
    }
    if (typeof question.validate === 'function') {
      const problem = question.validate(value);
      if (problem) problems.push(`${question.id}: ${problem}`);
    }
    if (question.type === 'select' && !question.choices.includes(value)) {
      problems.push(`${question.id}: "${value}" is not one of ${question.choices.join(', ')}`);
    }
  }
  return problems;
}
