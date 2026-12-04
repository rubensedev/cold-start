import { readFileSync } from 'node:fs';
import { render } from '../render.mjs';

const template = (path) => readFileSync(new URL(`../templates/hooks/${path}`, import.meta.url), 'utf8');

function block(command, label) {
  if (!command) return 'exit 0';
  return `echo "${label}"\n${command}\nexit $?`;
}

export function build({ answers, add }) {
  const vars = {
    ...answers,
    lintBlock: block(answers.lintCommand, 'pre-commit: lint'),
    testBlock: block(answers.testCommand, 'pre-push: tests'),
  };

  add('hooks', '.githooks/commit-msg', template('.githooks/commit-msg'));
  add('hooks', '.githooks/pre-commit', render(template('.githooks/pre-commit'), vars, { file: '.githooks/pre-commit' }));
  add('hooks', '.githooks/pre-push', render(template('.githooks/pre-push'), vars, { file: '.githooks/pre-push' }));
  add('hooks', '.githooks/post-merge', render(template('.githooks/post-merge'), vars, { file: '.githooks/post-merge' }));
  add('hooks', 'tools/validate-commit-msg.mjs', render(template('tools/validate-commit-msg.mjs'), vars, { file: 'tools/validate-commit-msg.mjs' }));
  add('hooks', 'tools/setup-hooks.mjs', template('tools/setup-hooks.mjs'));
}
