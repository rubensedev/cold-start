import { readFileSync } from 'node:fs';
import { taxonomyVars } from '../questions.mjs';
import { render } from '../render.mjs';

const template = (path) => readFileSync(new URL(`../templates/github/${path}`, import.meta.url), 'utf8');

function labelsSection(answers, taxonomy) {
  if (!answers.layers?.labels) {
    return 'This base does not manage labels. Define your own taxonomy and describe it here, so a newcomer can triage without asking.';
  }
  return [
    'The taxonomy is applied with `node tools/apply-labels.mjs`. See [docs/knowledge/triage.md](docs/knowledge/triage.md) for what each level means.',
    '',
    '| Axis | Labels |',
    '| --- | --- |',
    '| Type | `type:bug`, `type:feature`, `type:docs`, `type:refactor`, `type:chore`, `type:breaking-change` |',
    '| Status | `status:needs-triage`, `status:in-review`, `status:approved`, `status:blocked`, `status:done` |',
    `| Priority | ${taxonomy.priorityLabels} |`,
    `| Impact | ${taxonomy.impactLabels} |`,
    '| Size | `size:exception` |',
    '',
    '`status:approved` and `size:exception` are protected: only a maintainer applies them, and never as a side effect of another request.',
  ].join('\n');
}

function commandList(answers) {
  const lines = [];
  if (answers.packageManager && answers.packageManager !== 'none') {
    lines.push(`- Install: \`${answers.packageManager} install\``);
  }
  if (answers.lintCommand) lines.push(`- Lint: \`${answers.lintCommand}\``);
  if (answers.testCommand) lines.push(`- Test: \`${answers.testCommand}\``);
  if (answers.buildCommand) lines.push(`- Build: \`${answers.buildCommand}\``);
  if (answers.layers?.docs) lines.push('- Documentation: `node tools/check-docs.mjs`');
  return lines.length > 0 ? lines.join('\n') : '- No commands are configured yet.';
}

export function build({ answers, add }) {
  const taxonomy = taxonomyVars(answers);
  const vars = {
    ...answers,
    ...taxonomy,
    labelsSection: labelsSection(answers, taxonomy),
    commands: commandList(answers),
  };
  const form = (name) => render(template(`.github/ISSUE_TEMPLATE/${name}`), vars, { file: `.github/ISSUE_TEMPLATE/${name}` });

  // The forms carry the ranking a new issue arrives with, so intake never has
  // to invent one: the same configured default the triage workflow applies.
  add('github', '.github/ISSUE_TEMPLATE/feature_request.yml', form('feature_request.yml'));
  add('github', '.github/ISSUE_TEMPLATE/bug_report.yml', form('bug_report.yml'));
  add('github', '.github/ISSUE_TEMPLATE/config.yml', template('.github/ISSUE_TEMPLATE/config.yml'));
  add('github', '.github/PULL_REQUEST_TEMPLATE.md', template('.github/PULL_REQUEST_TEMPLATE.md'));
  add('github', 'CONTRIBUTING.md', render(template('CONTRIBUTING.md'), vars, { file: 'CONTRIBUTING.md' }));
}
