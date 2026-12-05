import { readFileSync } from 'node:fs';
import { taxonomyVars } from '../questions.mjs';
import { render } from '../render.mjs';

const template = (path) => readFileSync(new URL(`../templates/project/${path}`, import.meta.url), 'utf8');

/**
 * The autolink pair as one sentence. Both empty is a real answer — no
 * autolink — and a document that says "`` → ``" documents nothing, so the
 * absence is stated in words instead of left as an empty table cell.
 */
function autolinkReference(answers) {
  const prefix = String(answers.autolinkPrefix ?? '').trim();
  const url = String(answers.autolinkUrl ?? '').trim();
  if (prefix === '' || url === '') {
    return 'No autolink reference is configured, so `node tools/setup-autolinks.mjs` reports that and changes nothing.';
  }
  return `This repository links \`${prefix}123\` to \`${url.replace('<num>', '123')}\`, because the key prefix \`${prefix}\` is mapped to the template \`${url}\`.`;
}

export function build({ answers, add }) {
  // The board owns the same two axes as the labels, so it is offered — and
  // documents — the same levels: a field whose options are not the configured
  // ones is drift.
  const vars = { ...answers, ...taxonomyVars(answers), autolinkReference: autolinkReference(answers) };
  add(
    'project',
    'tools/setup-project.mjs',
    render(template('tools/setup-project.mjs'), vars, { file: 'tools/setup-project.mjs' }),
  );
  add(
    'project',
    'tools/setup-autolinks.mjs',
    render(template('tools/setup-autolinks.mjs'), vars, { file: 'tools/setup-autolinks.mjs' }),
  );
  add(
    'project',
    'docs/knowledge/github-project.md',
    render(template('docs/knowledge/github-project.md'), vars, { file: 'docs/knowledge/github-project.md' }),
  );
  add('project', 'docs/knowledge/github-setup.md', template('docs/knowledge/github-setup.md'));
}
