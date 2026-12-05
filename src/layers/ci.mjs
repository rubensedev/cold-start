const NODE_VERSION = '20';

function branches(answers) {
  const set = new Set([answers.defaultBranch]);
  if (answers.integrationBranch) set.add(answers.integrationBranch);
  return [...set];
}

function installCommand(answers) {
  switch (answers.packageManager) {
    case 'pnpm':
      return 'pnpm install';
    case 'yarn':
      return 'yarn install';
    default:
      return 'npm install';
  }
}

function headers(answers, name) {
  return [
    `name: ${name}`,
    '',
    'on:',
    '  push:',
    '    branches:',
    ...branches(answers).map((branch) => `      - ${branch}`),
    '  pull_request:',
    '',
    'permissions:',
    '  contents: read',
    '',
  ];
}

function checksWorkflow(answers) {
  const lines = [
    ...headers(answers, 'checks'),
    'jobs:',
    '  checks:',
    '    name: checks',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-node@v4',
    '        with:',
    `          node-version: '${NODE_VERSION}'`,
  ];

  if (answers.packageManager && answers.packageManager !== 'none') {
    lines.push('      - name: install', `        run: ${installCommand(answers)}`);
  }

  const steps = [
    ['lint', answers.lintCommand],
    ['test', answers.testCommand],
    ['build', answers.buildCommand],
  ];
  for (const [name, command] of steps) {
    if (!command) continue;
    lines.push(`      - name: ${name}`, `        run: ${command}`);
  }

  return `${lines.join('\n')}\n`;
}

function docsWorkflow(answers) {
  const lines = [
    ...headers(answers, 'documentation'),
    'jobs:',
    '  docs:',
    '    name: documentation',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-node@v4',
    '        with:',
    `          node-version: '${NODE_VERSION}'`,
    '      - name: check documentation',
    '        run: node tools/check-docs.mjs',
  ];
  return `${lines.join('\n')}\n`;
}

export function build({ answers, add }) {
  add('ci', '.github/workflows/checks.yml', checksWorkflow(answers));
  if (answers.layers?.docs) {
    add('ci', '.github/workflows/docs.yml', docsWorkflow(answers));
  }
}
