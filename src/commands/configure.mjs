import { join, resolve } from 'node:path';
import { basename } from 'node:path';
import { buildPlan } from '../plan.mjs';
import { BASELINE_DIR, MANIFEST_FILE, buildManifest, parseManifest, serializeManifest } from '../manifest.mjs';
import { askAnswers, resolveDefaults, unrunnableCommands, validateAnswers } from '../questions.mjs';
import { answersFromFlags, mergeAnswers, readConfigFile } from '../answers.mjs';
import { listEntries, readIfExists, writeText } from '../fs.mjs';

/**
 * Adopt a project that already exists. The rule that cannot bend: a file this
 * command did not create is never overwritten without --force, and a file it
 * skipped is never recorded as managed, so a later upgrade cannot touch it.
 *
 * The mirror rule matters just as much: a file this command created in an
 * earlier run is still ours after a skipped re-run, so it stays managed. Only
 * losing that record would silence the upgrade that owns it.
 */
export async function runConfigure({ args, flags, baseVersion, out = console, ask = null }) {
  const target = resolve(args[0] ?? '.');
  const entries = await listEntries(target);
  if (entries === null) {
    throw new Error(`${target} does not exist. Use \`new\` to create a project.`);
  }

  const previousText = await readIfExists(join(target, MANIFEST_FILE));
  const previous = previousText ? parseManifest(previousText) : null;

  // Precedence: flags, then a config file, then the answers this project
  // already recorded, then the defaults. Re-running configure must not reset
  // answers the user gave once: it is an adoption step, not a fresh scaffold.
  const config = await readConfigFile(flags.config);
  const stored = previous?.answers ?? {};
  const merged = mergeAnswers(mergeAnswers(stored, config), answersFromFlags(flags));
  const answers = ask
    ? await askAnswers({
        given: mergeAnswers(config, answersFromFlags(flags)),
        defaults: { ...stored, name: stored.name ?? basename(target) },
        ask,
      })
    : resolveDefaults({ ...merged, name: merged.name ?? basename(target) });

  const problems = validateAnswers(answers);
  if (problems.length > 0) {
    throw new Error(`the answers are incomplete:\n  ${problems.join('\n  ')}`);
  }

  // Adopting a project that already defines its scripts is the case where
  // `npm test` means something; without that file the same rule as `new` holds.
  const unrunnable = unrunnableCommands(answers, {
    hasPackageJson: (await readIfExists(join(target, 'package.json'))) !== null,
  });
  if (unrunnable.length > 0) {
    throw new Error(
      `this project has no package.json, so these cannot work:\n  ${unrunnable.join('\n  ')}\n\n` +
        'Answer the command itself (for example --test-command "node --test") or leave them empty.',
    );
  }

  const plan = buildPlan(answers, { baseVersion });

  const created = [];
  const identical = [];
  const skipped = [];
  const overwritten = [];

  // A project that already owns its documentation router cannot receive the
  // generated corpus: the documents would exist and the router would not link
  // them, which is exactly the incoherence docs-check reports. Skip the whole
  // corpus instead of shipping a broken half.
  const existingRouter = await readIfExists(join(target, 'docs/index.md'));
  const routerConflicts =
    existingRouter !== null && existingRouter !== plan.files.get('docs/index.md') && flags.force !== true;
  const corpusPaths = ['docs-check.config.json', 'tools/check-docs.mjs'];
  const inCorpus = (path) =>
    (routerConflicts && (path.startsWith('docs/') || corpusPaths.includes(path))) || false;

  for (const [path, content] of plan.files) {
    if (inCorpus(path)) {
      skipped.push({ path, reason: 'the project already owns docs/index.md; the generated corpus was skipped' });
      continue;
    }

    const current = await readIfExists(join(target, path));

    if (current === null) {
      await writeText(join(target, path), content);
      await writeText(join(target, BASELINE_DIR, path), content);
      created.push(path);
      continue;
    }

    if (current === content) {
      if ((await readIfExists(join(target, BASELINE_DIR, path))) === null) {
        await writeText(join(target, BASELINE_DIR, path), content);
      }
      identical.push(path);
      continue;
    }

    if (flags.force === true) {
      await writeText(join(target, path), content);
      await writeText(join(target, BASELINE_DIR, path), content);
      overwritten.push(path);
      continue;
    }

    skipped.push({ path, reason: 'already exists with different content; left untouched' });
  }

  const owned = plan.files;
  const manifest = buildManifest({
    version: baseVersion,
    answers: { ...(previous?.answers ?? {}), ...answers },
    files: new Map([...owned].filter(([path]) => !skipped.some((entry) => entry.path === path))),
  });
  if (previous) {
    // Everything this project already owned stays owned, including the files
    // that were skipped above: skipping is a decision about writing, never
    // about who is responsible for the file afterwards.
    for (const [path, hash] of Object.entries(previous.managed)) {
      if (!manifest.managed[path]) manifest.managed[path] = hash;
    }
  }
  await writeText(join(target, MANIFEST_FILE), serializeManifest(manifest));

  out.log(`${created.length} file(s) created, ${identical.length} already correct, ${skipped.length} skipped`);
  for (const entry of skipped) out.log(`  skipped ${entry.path}: ${entry.reason}`);
  if (routerConflicts) {
    out.log(
      '\nThis project already has docs/index.md, so the generated documentation corpus was not written.\n' +
        'Register your own documents there, or remove docs/index.md and re-run to take the generated one.',
    );
  }
  if (overwritten.length > 0) {
    out.log(`  overwritten with --force: ${overwritten.join(', ')}`);
  }
  if (skipped.length > 0) {
    out.log('\nRe-run with --force to replace the skipped files, or delete them and run this again.');
  }

  return { target, created, identical, skipped, overwritten, answers, manifest };
}
