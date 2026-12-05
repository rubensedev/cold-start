import { readFileSync } from 'node:fs';
import { taxonomyVars } from '../questions.mjs';
import { render } from '../render.mjs';

const template = (path) => readFileSync(new URL(`../templates/project/${path}`, import.meta.url), 'utf8');

export function build({ answers, add }) {
  // The board owns the same two axes as the labels, so it is offered — and
  // documents — the same levels: a field whose options are not the configured
  // ones is drift.
  const vars = { ...answers, ...taxonomyVars(answers) };
  add(
    'project',
    'tools/setup-project.mjs',
    render(template('tools/setup-project.mjs'), vars, { file: 'tools/setup-project.mjs' }),
  );
  add(
    'project',
    'docs/knowledge/github-project.md',
    render(template('docs/knowledge/github-project.md'), vars, { file: 'docs/knowledge/github-project.md' }),
  );
  add('project', 'docs/knowledge/github-setup.md', template('docs/knowledge/github-setup.md'));
}
