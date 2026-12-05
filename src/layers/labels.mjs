import { readFileSync } from 'node:fs';
import { levelList, taxonomyVars } from '../questions.mjs';
import { render } from '../render.mjs';

const template = (path) => readFileSync(new URL(`../templates/labels/${path}`, import.meta.url), 'utf8');

// The meanings are documentation, not data: a level the questionnaire added but
// this table does not describe is written down as configured, never invented.
const PRIORITY_MEANINGS = {
  P0: 'Data loss, a security exposure, or a user who cannot work at all. Reserved: nothing else qualifies.',
  P1: 'Important and time-sensitive; it displaces other planned work.',
  P2: 'Normal work.',
  P3: 'Worth doing eventually; it should never displace P1 or P2.',
};

const IMPACT_MEANINGS = {
  'user-facing': 'Someone outside the team notices the change',
  internal: 'Only maintainers notice it',
};

const UNDESCRIBED = 'This repository defines it; ask a maintainer what it covers';

function levelRows(axis, levels, meanings) {
  return levels.map((level) => `| \`${axis}:${level}\` | ${meanings[level] ?? UNDESCRIBED} |`).join('\n');
}

function projectBlock(answers) {
  if (answers.layers?.project !== true) return '';
  // A YAML single-quoted scalar escapes a quote by doubling it, and a newline
  // would end the scalar. The title is free text, so it is made safe here: a
  // title with an apostrophe used to produce a workflow that cannot parse.
  const title = String(answers.projectTitle ?? `${answers.name} triage`)
    .replace(/\r?\n/g, ' ')
    .replace(/'/g, "''");
  // Built line by line: a template literal here would try to interpolate the
  // GitHub expression `${{ ... }}`, which is why the generated file is not
  // written as one.
  return [
    '',
    '      - name: add the issue to the board',
    "        if: env.PROJECT_TOKEN != ''",
    '        env:',
    '          REPO: ${{ github.repository }}',
    '          URL: ${{ github.event.issue.html_url }}',
    `          TITLE: '${title}'`,
    '        run: |',
    '          export GH_TOKEN="$PROJECT_TOKEN"',
    '          OWNER="${REPO%%/*}"',
    '          NUMBER=$(gh project list --owner "$OWNER" --format json --limit 200 | jq -r --arg t "$TITLE" \'.projects[] | select(.title == $t) | .number\')',
    '          if [ -z "$NUMBER" ]; then',
    '            echo "::error::no project titled \"$TITLE\" is reachable with this credential; run node tools/setup-project.mjs --sync, or fix the credential"',
    '            exit 1',
    '          fi',
    '          gh project item-add "$NUMBER" --owner "$OWNER" --url "$URL"',
    '',
  ].join('\n');
}

function labelVars(answers) {
  const taxonomy = taxonomyVars(answers);
  const priorityLevels = levelList(taxonomy.priorityLevels);
  const impactLevels = levelList(taxonomy.impactLevels);
  return {
    ...taxonomy,
    priorityRows: levelRows('priority', priorityLevels, PRIORITY_MEANINGS),
    impactRows: levelRows('impact', impactLevels, IMPACT_MEANINGS),
    priorityRanking: priorityLevels.map((level) => `priority:${level}`).join('  >  '),
    impactPreference: impactLevels.map((level) => `\`impact:${level}\``).join(' before '),
  };
}

export function build({ answers, add }) {
  const vars = { ...answers, ...labelVars(answers), projectBlock: projectBlock(answers) };
  add('labels', 'docs/knowledge/triage.md', render(template('docs/knowledge/triage.md'), vars, { file: 'docs/knowledge/triage.md' }));
  add('labels', 'tools/apply-labels.mjs', render(template('tools/apply-labels.mjs'), vars, { file: 'tools/apply-labels.mjs' }));
  add(
    'labels',
    '.github/workflows/triage.yml',
    render(template('.github/workflows/triage.yml'), vars, { file: '.github/workflows/triage.yml' }),
  );
  add('labels', 'tools/approve-issue.mjs', template('tools/approve-issue.mjs'));
}
