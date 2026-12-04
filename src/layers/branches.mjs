import { readFileSync } from 'node:fs';
import { render } from '../render.mjs';

const template = (path) => readFileSync(new URL(`../templates/branches/${path}`, import.meta.url), 'utf8');

export function build({ answers, add }) {
  add(
    'branches',
    'tools/setup-branches.mjs',
    render(template('tools/setup-branches.mjs'), answers, { file: 'tools/setup-branches.mjs' }),
  );
  add('branches', 'docs/knowledge/branches.md', render(template('docs/knowledge/branches.md'), answers, { file: 'docs/knowledge/branches.md' }));
}
