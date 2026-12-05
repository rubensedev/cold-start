import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPlan } from '../src/plan.mjs';
import { resolveDefaults } from '../src/questions.mjs';

const VERSION = '0.2.0';
const answers = resolveDefaults({ name: 'demo' });

/**
 * The generated tools take their backend by injection, so the whole behaviour
 * is observable without `gh`, a network, or a child process. Each one is read
 * from the generated plan — never from `tools/` — because the templates are
 * what this repository ships.
 */
function generatedTool(relPath) {
  const source = buildPlan(answers, { baseVersion: VERSION }).files.get(relPath);
  assert.ok(source, `${relPath} is part of the generated plan`);
  return source;
}

async function withTool(relPath, run) {
  const dir = await mkdtemp(join(tmpdir(), 'hot-start-gh-gh-tool-'));
  try {
    const file = join(dir, 'tool.mjs');
    await writeFile(file, generatedTool(relPath), 'utf8');
    const module = await import(pathToFileURL(file).href);
    assert.equal(typeof module.main, 'function', `${relPath} exports main`);
    return await run(module.main);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function capture() {
  const chunks = [];
  return {
    write(text) {
      chunks.push(String(text));
      return true;
    },
    text() {
      return chunks.join('');
    },
  };
}

/** Records every call and answers with whatever the handler scripts. */
function fakeGh(handler = () => ({ ok: true, code: 0, stdout: '', stderr: '' })) {
  const calls = [];
  const gh = (args, body) => {
    calls.push({ args, body });
    return handler(args, body) ?? { ok: true, code: 0, stdout: '', stderr: '' };
  };
  gh.calls = calls;
  return gh;
}

const ok = (data) => ({ ok: true, code: 0, stdout: typeof data === 'string' ? data : JSON.stringify(data), stderr: '' });
const failed = (stderr, code = 1) => ({ ok: false, code, stdout: '', stderr });

test('approve-issue refuses without the order it would quote', async () => {
  await withTool('tools/approve-issue.mjs', (main) => {
    const out = capture();
    const err = capture();
    const gh = fakeGh();

    const code = main({ argv: ['12'], gh, out, err });

    assert.equal(code, 2);
    assert.equal(out.text(), '');
    assert.match(err.text(), /refusing to approve without --instruction\./);
    assert.match(err.text(), /Usage: node tools\/approve-issue\.mjs/);
    assert.equal(gh.calls.length, 0, 'nothing is read or written before the order exists');
  });
});

test('approve-issue edits the label and records the instruction verbatim', async () => {
  await withTool('tools/approve-issue.mjs', (main) => {
    const out = capture();
    const err = capture();
    const gh = fakeGh((args) => {
      if (args[0] === 'issue' && args[1] === 'view') {
        return ok({ number: 12, state: 'OPEN', title: 'Fix it', labels: [{ name: 'status:needs-triage' }] });
      }
      return ok('');
    });

    const instruction = 'approved, go ahead — do all the issues';
    const code = main({ argv: ['12', '--instruction', instruction], gh, out, err });

    assert.equal(code, 0);
    assert.equal(err.text(), '');
    assert.match(out.text(), /issue #12: approved and recorded/);

    const edit = gh.calls.find((call) => call.args[0] === 'issue' && call.args[1] === 'edit');
    assert.ok(edit, 'the label edit was attempted');
    assert.deepEqual(edit.args, [
      'issue',
      'edit',
      '12',
      '--add-label',
      'status:approved',
      '--remove-label',
      'status:needs-triage',
    ]);

    const comment = gh.calls.find((call) => call.args[0] === 'issue' && call.args[1] === 'comment');
    assert.ok(comment, 'the instruction was recorded as a comment');
    assert.deepEqual(comment.args.slice(0, 4), ['issue', 'comment', '12', '--body']);
    assert.ok(comment.args[4].includes(`«${instruction}»`), 'the words are quoted, not paraphrased');
    assert.match(comment.args[4], /Label applied: status:approved/);
  });
});

test('approve-issue exits 1 when gh refuses the approval', async () => {
  await withTool('tools/approve-issue.mjs', (main) => {
    const out = capture();
    const err = capture();
    const gh = fakeGh((args) => {
      if (args[0] === 'issue' && args[1] === 'view') {
        return ok({ number: 7, state: 'OPEN', title: 'Broken', labels: [{ name: 'type:bug' }] });
      }
      return failed('HTTP 403: Resource not accessible by integration');
    });

    const code = main({ argv: ['7', '--instruction', 'go ahead'], gh, out, err });

    assert.equal(code, 1);
    assert.match(err.text(), /cannot approve #7: HTTP 403: Resource not accessible by integration/);
    assert.equal(
      gh.calls.some((call) => call.args[1] === 'comment'),
      false,
      'an approval that did not happen records no instruction',
    );
  });
});

test('apply-labels gives every label its colour, description and force flag', async () => {
  await withTool('tools/apply-labels.mjs', (main) => {
    const out = capture();
    const err = capture();
    const gh = fakeGh();

    const code = main({ argv: [], gh, out, err });

    assert.equal(code, 0);
    assert.equal(err.text(), '');

    // Two operations on one vocabulary: the taxonomy is created, and the labels
    // GitHub creates in every repository are deleted so only one remains.
    const creates = gh.calls.filter(({ args }) => args[1] === 'create');
    const deletes = gh.calls.filter(({ args }) => args[1] === 'delete');
    assert.equal(creates.length, 18, 'the whole taxonomy is applied');
    assert.equal(deletes.length, 9, 'the built-in labels are removed');
    assert.equal(creates.length + deletes.length, gh.calls.length, 'nothing else is asked of gh');

    const names = new Set();
    for (const { args } of creates) {
      assert.deepEqual(args.slice(0, 3), ['label', 'create', args[2]]);
      assert.match(args[2], /^(type|status|priority|impact|size):/, `${args[2]} is a taxonomy label`);
      assert.equal(args.length, 8, `${args[2]} carries exactly name, colour, description and force`);
      assert.equal(args[3], '--color');
      assert.match(args[4], /^[0-9a-f]{6}$/, `${args[2]} has a hex colour`);
      assert.equal(args[5], '--description');
      assert.ok(args[6].length > 0, `${args[2]} has a description`);
      assert.equal(args[7], '--force', `${args[2]} updates instead of failing`);
      names.add(args[2]);
    }
    assert.equal(names.size, 18, 'no label is applied twice');
    assert.ok(names.has('status:done'), 'closed issues have a status label');

    for (const { args } of deletes) {
      assert.equal(args[0], 'label', `${args[2]} is a label operation`);
      assert.equal(args.length, 4, `${args[2]} is deleted by name, with nothing to configure`);
      assert.match(args[2], /^[a-z][a-z ]*$/, `${args[2]} is a GitHub default, not a taxonomy label`);
    }

    assert.match(out.text(), /labels: 18 applied, 0 failed/);
    assert.match(out.text(), /built-in labels: 9 removed, 0 already absent, 0 failed/);
  });
});

test('apply-labels exits 1 when one label cannot be applied', async () => {
  await withTool('tools/apply-labels.mjs', (main) => {
    const out = capture();
    const err = capture();
    const gh = fakeGh((args) => (args[2] === 'type:bug' ? failed('HTTP 403') : ok('')));

    const code = main({ argv: [], gh, out, err });

    assert.equal(code, 1);
    assert.match(err.text(), /failed: type:bug — HTTP 403/);
    assert.match(out.text(), /labels: 17 applied, 1 failed/);
    assert.equal(
      gh.calls.filter(({ args }) => args[1] === 'create').length,
      18,
      'one failure does not stop the rest of the taxonomy',
    );
  });
});

test('setup-branches --check exits 2 when protection is missing', async () => {
  await withTool('tools/setup-branches.mjs', (main) => {
    const out = capture();
    const err = capture();
    const gh = fakeGh((args) => {
      if (args[0] === 'repo') {
        return ok({ owner: { login: 'rubensedev' }, name: 'demo', defaultBranchRef: { name: answers.defaultBranch } });
      }
      const path = String(args[1] ?? '');
      if (path.endsWith('/protection')) return failed('Branch not protected', 404);
      if (args[0] === 'api' && args[1] === 'repos/rubensedev/demo') return ok('true');
      return ok('');
    });

    const code = main({ argv: ['--check', '--owner', 'rubensedev', '--repo', 'demo'], gh, out, err });

    assert.equal(code, 2);
    assert.equal(err.text(), '');
    assert.match(out.text(), new RegExp(`pending: protection on ${answers.defaultBranch} differs or is missing`));
    assert.match(out.text(), new RegExp(`pending: protection on ${answers.integrationBranch} differs or is missing`));
    assert.match(out.text(), /2 change\(s\) pending/);
    assert.equal(
      gh.calls.some((call) => call.args.includes('-X')),
      false,
      'a check never asks gh to change anything',
    );
  });
});

test('setup-branches --check exits 0 when the branches already hold', async () => {
  await withTool('tools/setup-branches.mjs', (main) => {
    const out = capture();
    const err = capture();
    const gh = fakeGh((args) => {
      if (args[0] === 'repo') {
        return ok({ owner: { login: 'rubensedev' }, name: 'demo', defaultBranchRef: { name: answers.defaultBranch } });
      }
      const path = String(args[1] ?? '');
      if (path.endsWith('/protection')) {
        return ok({
          allow_force_pushes: { enabled: false },
          allow_deletions: { enabled: false },
          required_pull_request_reviews: { required_approving_review_count: 0 },
        });
      }
      if (args[0] === 'api' && args[1] === 'repos/rubensedev/demo') return ok('true');
      return ok('');
    });

    const code = main({ argv: ['--check', '--owner', 'rubensedev', '--repo', 'demo'], gh, out, err });

    assert.equal(code, 0);
    assert.equal(err.text(), '');
    assert.match(out.text(), /repo(?:sitory)?: rubensedev\/demo/);
    assert.match(out.text(), /branches: up to date/);
  });
});

test('setup-project --check exits 2 when the board does not exist', async () => {
  await withTool('tools/setup-project.mjs', (main) => {
    const out = capture();
    const err = capture();
    const gh = fakeGh((args) => {
      if (args[0] === 'repo') return ok({ owner: { login: 'rubensedev', type: 'User' }, name: 'demo' });
      if (args[0] === 'project' && args[1] === 'list') return ok({ projects: [] });
      return ok('');
    });

    const code = main({ argv: ['--check', '--owner', 'rubensedev'], gh, out, err });

    assert.equal(code, 2);
    assert.equal(err.text(), '');
    assert.ok(
      out.text().includes(`pending: project "${answers.projectTitle}" does not exist`),
      'the missing board is named with the title it would be created under',
    );
    assert.match(out.text(), /1 change\(s\) pending/);

    const list = gh.calls.find((call) => call.args[0] === 'project' && call.args[1] === 'list');
    assert.deepEqual(list.args, ['project', 'list', '--owner', 'rubensedev', '--format', 'json', '--limit', '100']);
  });
});

test('setup-project --check exits 0 when the board and its fields exist', async () => {
  await withTool('tools/setup-project.mjs', (main) => {
    const out = capture();
    const err = capture();
    const gh = fakeGh((args) => {
      if (args[0] === 'repo') return ok({ owner: { login: 'rubensedev', type: 'User' }, name: 'demo' });
      if (args[0] === 'project' && args[1] === 'list') {
        return ok({ projects: [{ title: answers.projectTitle, number: 3 }] });
      }
      if (args[0] === 'project' && args[1] === 'field-list') {
        return ok({
          fields: [
            { name: 'Priority', options: [{ name: 'P0' }, { name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
            { name: 'Impact', options: [{ name: 'user-facing' }, { name: 'internal' }] },
          ],
        });
      }
      return ok('');
    });

    const code = main({ argv: ['--check', '--owner', 'rubensedev'], gh, out, err });

    assert.equal(code, 0);
    assert.equal(err.text(), '');
    assert.ok(out.text().includes(`project: "${answers.projectTitle}" (#3) exists`));
    assert.match(out.text(), /project: up to date/);

    const fields = gh.calls.find((call) => call.args[0] === 'project' && call.args[1] === 'field-list');
    assert.deepEqual(fields.args, ['project', 'field-list', '3', '--owner', 'rubensedev', '--format', 'json']);
  });
});

test('every generated tool keeps its help and rejects unknown arguments without exiting', async () => {
  const tools = [
    ['tools/apply-labels.mjs', 'Usage: node tools/apply-labels.mjs'],
    ['tools/approve-issue.mjs', 'Usage: node tools/approve-issue.mjs'],
    ['tools/setup-branches.mjs', 'Usage: node tools/setup-branches.mjs'],
    ['tools/setup-project.mjs', 'Usage: node tools/setup-project.mjs'],
  ];

  for (const [relPath, usage] of tools) {
    await withTool(relPath, (main) => {
      const helpOut = capture();
      const helpErr = capture();
      const helpGh = fakeGh();
      assert.equal(main({ argv: ['--help'], gh: helpGh, out: helpOut, err: helpErr }), 0, `${relPath} --help exits 0`);
      assert.ok(helpOut.text().includes(usage), `${relPath} --help prints its usage`);
      assert.equal(helpErr.text(), '');
      assert.equal(helpGh.calls.length, 0, `${relPath} --help touches nothing`);

      const badOut = capture();
      const badErr = capture();
      const badGh = fakeGh();
      assert.equal(main({ argv: ['--nope'], gh: badGh, out: badOut, err: badErr }), 2, `${relPath} rejects an unknown argument`);
      assert.match(badErr.text(), /unknown argument: --nope/);
      assert.equal(badGh.calls.length, 0);
    });
  }
});
