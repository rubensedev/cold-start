import { spawnSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { buildPlan } from '../plan.mjs';
import { BASELINE_DIR, MANIFEST_FILE, buildManifest, serializeManifest } from '../manifest.mjs';
import { askAnswers, resolveDefaults, unrunnableCommands, validateAnswers } from '../questions.mjs';
import { answersFromFlags, mergeAnswers, readConfigFile } from '../answers.mjs';
import { exists, listEntries, writeText } from '../fs.mjs';

function nextSteps(answers, dir, initGit) {
  const steps = [`cd ${basename(dir)}`];
  if (answers.layers?.docs) steps.push('node tools/check-docs.mjs');
  if (!initGit) steps.push('git init');
  if (!initGit && answers.layers?.hooks) steps.push('node tools/setup-hooks.mjs');
  if (answers.layers?.labels) steps.push('node tools/apply-labels.mjs');
  if (answers.layers?.project) steps.push('node tools/setup-project.mjs');
  if (answers.layers?.branches) steps.push('node tools/setup-branches.mjs');
  if (answers.layers?.project && answers.autolinkPrefix && answers.autolinkUrl) steps.push('node tools/setup-autolinks.mjs');
  steps.push('git add -A && git commit -m "chore: initial commit"');
  return steps;
}

export async function runNew({ args, flags, baseVersion, out = console, ask = null }) {
  const target = resolve(args[0] ?? '.');
  const entries = await listEntries(target);
  const blocking = (entries ?? []).filter((entry) => entry !== '.git' && entry !== '.gitignore');

  if (entries !== null && blocking.length > 0 && flags.force !== true) {
    throw new Error(
      `${target} already has files (${blocking.slice(0, 5).join(', ')}${blocking.length > 5 ? ', ...' : ''}). ` +
        'Use `configure` to adopt an existing project, or --force to write anyway.',
    );
  }

  const config = await readConfigFile(flags.config);
  const merged = mergeAnswers(config, answersFromFlags(flags));
  const answers = ask
    ? await askAnswers({ given: merged, defaults: { name: merged.name ?? basename(target) }, ask })
    : resolveDefaults({ ...merged, name: merged.name ?? basename(target) });

  const problems = validateAnswers(answers);
  if (problems.length > 0) {
    throw new Error(`the answers are incomplete:\n  ${problems.join('\n  ')}`);
  }

  const unrunnable = unrunnableCommands(answers, { hasPackageJson: false });
  if (unrunnable.length > 0) {
    throw new Error(
      `a fresh scaffold writes no package.json, so these cannot work:\n  ${unrunnable.join('\n  ')}\n\n` +
        'Answer the command itself (for example --test-command "node --test"), leave them empty, ' +
        'or run `configure` inside a project that already has a package.json.',
    );
  }

  const plan = buildPlan(answers, { baseVersion });

  if (flags.print === true) {
    for (const path of [...plan.files.keys()].sort()) out.log(path);
    out.log(`\n${plan.files.size} file(s) would be written to ${target}`);
    return { planned: [...plan.files.keys()].sort(), written: [], skipped: [], target };
  }

  const written = [];
  for (const [path, content] of plan.files) {
    await writeText(join(target, path), content);
    await writeText(join(target, BASELINE_DIR, path), content);
    written.push(path);
  }

  const manifest = buildManifest({ version: baseVersion, answers, files: plan.files });
  await writeText(join(target, MANIFEST_FILE), serializeManifest(manifest));

  let git = null;
  if (flags['init-git'] === true) {
    const options = { cwd: target, encoding: 'utf8', shell: process.platform === 'win32' };
    // `git init -b` needs git 2.28; naming the unborn branch works everywhere.
    const init = spawnSync('git', ['init'], options);
    let ok = init.status === 0;
    let detail = (init.stderr || init.stdout).trim();
    if (ok) {
      const head = spawnSync('git', ['symbolic-ref', 'HEAD', `refs/heads/${answers.defaultBranch}`], options);
      ok = head.status === 0;
      if (!ok) detail = (head.stderr || head.stdout).trim();
    }
    git = { ok, detail };
    if (git.ok && answers.layers?.hooks) {
      spawnSync(process.execPath, [join(target, 'tools/setup-hooks.mjs')], {
        cwd: target,
        encoding: 'utf8',
      });
    }
  }

  out.log(`${written.length} file(s) written to ${target}`);
  out.log(`managed by ${MANIFEST_FILE} (version ${baseVersion})`);
  out.log('\nnext:');
  for (const step of nextSteps(answers, target, flags['init-git'] === true)) out.log(`  ${step}`);
  if (git) out.log(git.ok ? '\ngit initialised' : `\ngit init failed: ${git.detail}`);

  return { target, planned: written, written, skipped: [], answers, manifest, git };
}

export async function directoryIsEmpty(dir) {
  const entries = await listEntries(dir);
  return entries === null || entries.length === 0;
}

export async function pathTaken(dir, relativePath) {
  return exists(join(dir, relativePath));
}
