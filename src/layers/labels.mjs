import { readFileSync } from 'node:fs';
import { render } from '../render.mjs';

const template = (path) => readFileSync(new URL(`../templates/labels/${path}`, import.meta.url), 'utf8');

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

export function build({ answers, add }) {
  const vars = { ...answers, projectBlock: projectBlock(answers) };
  add('labels', 'docs/knowledge/triage.md', render(template('docs/knowledge/triage.md'), vars, { file: 'docs/knowledge/triage.md' }));
  add('labels', 'tools/apply-labels.mjs', template('tools/apply-labels.mjs'));
  add('labels', '.github/workflows/triage.yml', render(template('.github/workflows/triage.yml'), vars, { file: '.github/workflows/triage.yml' }));
  add('labels', 'tools/approve-issue.mjs', template('tools/approve-issue.mjs'));
}
