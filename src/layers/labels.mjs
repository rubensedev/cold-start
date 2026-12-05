import { readFileSync } from 'node:fs';

const template = (path) => readFileSync(new URL(`../templates/labels/${path}`, import.meta.url), 'utf8');

export function build({ add }) {
  add('labels', 'docs/knowledge/triage.md', template('docs/knowledge/triage.md'));
  add('labels', 'tools/apply-labels.mjs', template('tools/apply-labels.mjs'));
  add('labels', '.github/workflows/triage.yml', template('.github/workflows/triage.yml'));
  add('labels', 'tools/approve-issue.mjs', template('tools/approve-issue.mjs'));
}
