import { readFileSync } from 'node:fs';
import { render } from '../render.mjs';

const template = (path) => readFileSync(new URL(`../templates/project/${path}`, import.meta.url), 'utf8');

export function build({ answers, add }) {
  add(
    'project',
    'tools/setup-project.mjs',
    render(template('tools/setup-project.mjs'), answers, { file: 'tools/setup-project.mjs' }),
  );
  add('project', 'docs/knowledge/github-project.md', template('docs/knowledge/github-project.md'));
  add('project', 'docs/knowledge/github-setup.md', template('docs/knowledge/github-setup.md'));
}
