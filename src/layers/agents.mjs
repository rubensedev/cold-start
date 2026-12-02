import { readFileSync } from 'node:fs';
import { render } from '../render.mjs';

const template = (...parts) =>
  readFileSync(new URL(`../templates/agents/${parts.join('/')}`, import.meta.url), 'utf8');

function commandList(answers) {
  const lines = [];
  if (answers.packageManager && answers.packageManager !== 'none') {
    lines.push(`- \`${answers.packageManager} install\` — install dependencies`);
  }
  if (answers.lintCommand) lines.push(`- \`${answers.lintCommand}\` — lint`);
  if (answers.testCommand) lines.push(`- \`${answers.testCommand}\` — run the tests`);
  if (answers.buildCommand) lines.push(`- \`${answers.buildCommand}\` — build`);
  if (answers.layers?.docs) lines.push('- `node tools/check-docs.mjs` — check the documentation');
  if (answers.layers?.hooks) lines.push('- `node tools/setup-hooks.mjs` — install the git hooks');
  if (answers.layers?.labels) lines.push('- `node tools/apply-labels.mjs` — apply the label taxonomy');
  if (answers.layers?.project) lines.push('- `node tools/setup-project.mjs` — create the GitHub Project fields');
  return lines.length > 0 ? lines.join('\n') : '- No commands are configured yet.';
}

export function build({ answers, add }) {
  const language = answers.language === 'es' ? 'es' : 'en';
  const vars = { ...answers, commands: commandList(answers) };

  add('agents', 'AGENTS.md', render(template(language, 'AGENTS.md'), vars, { file: 'AGENTS.md' }));
  add('agents', 'skills/README.md', template('skills/README.md'));
  add('agents', 'tasks/README.md', template('tasks/README.md'));
  add('agents', 'tasks/_template.md', render(template('tasks/_template.md'), vars, { file: 'tasks/_template.md' }));
}
