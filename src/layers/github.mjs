import { readFileSync } from 'node:fs';
import { render } from '../render.mjs';

const template = (path) => readFileSync(new URL(`../templates/github/${path}`, import.meta.url), 'utf8');

function labelsSection(answers) {
  if (!answers.layers?.labels) {
    return 'This base does not manage labels. Define your own taxonomy and describe it here, so a newcomer can triage without asking.';
  }
  return [
    'The taxonomy is applied with `node tools/apply-labels.mjs`. See [docs/knowledge/triage.md](docs/knowledge/triage.md) for what each level means.',
    '',
    '| Axis | Labels |',
    '| --- | --- |',
    '| Type | `type:bug`, `type:feature`, `type:docs`, `type:refactor`, `type:chore`, `type:breaking-change` |',
    '| Status | `status:needs-triage`, `status:in-review`, `status:approved`, `status:blocked` |',
    '| Priority | `priority:P0`, `priority:P1`, `priority:P2`, `priority:P3` |',
    '| Impact | `impact:user-facing`, `impact:internal` |',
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
  const vars = { ...answers, labelsSection: labelsSection(answers), commands: commandList(answers) };

  add('github', '.github/ISSUE_TEMPLATE/feature_request.yml', template('.github/ISSUE_TEMPLATE/feature_request.yml'));
  add('github', '.github/ISSUE_TEMPLATE/bug_report.yml', template('.github/ISSUE_TEMPLATE/bug_report.yml'));
  add('github', '.github/ISSUE_TEMPLATE/config.yml', template('.github/ISSUE_TEMPLATE/config.yml'));
  add('github', '.github/PULL_REQUEST_TEMPLATE.md', template('.github/PULL_REQUEST_TEMPLATE.md'));
  add('github', 'CONTRIBUTING.md', render(template('CONTRIBUTING.md'), vars, { file: 'CONTRIBUTING.md' }));
}
