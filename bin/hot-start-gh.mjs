#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { ArgError, assertFlagsFor, parseArgs } from '../src/args.mjs';
import { createAsker } from '../src/prompt.mjs';
import { runNew } from '../src/commands/new.mjs';
import { runConfigure } from '../src/commands/configure.mjs';
import { runUpgrade } from '../src/commands/upgrade.mjs';
import { RenderError } from '../src/render.mjs';
import { ManifestError } from '../src/manifest.mjs';
import { PlanError } from '../src/plan.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const HELP = `hot-start-gh ${pkg.version}

Generate a project base from a questionnaire, then keep it updatable.

Usage
  hot-start-gh new [dir] [options]        scaffold a new project
  hot-start-gh configure [dir] [options]  adopt an existing project
  hot-start-gh upgrade [dir] [options]    bring a generated project up to date
  hot-start-gh help | --help | -h
  hot-start-gh version | -v

Answers
  --name <value>                --description <value>
  --license <MIT|none>          --language <en|es>
  --default-branch <value>      --integration-branch <value>
  --package-manager <npm|pnpm|yarn|none>
  --test-command <value>        --lint-command <value>
  --build-command <value>       --project-title <value>
  --config <file>               answers from a JSON file, flags win

Layers (all enabled by default)
  --layer-docs / --no-layer-docs
  --layer-agents / --no-layer-agents
  --layer-github / --no-layer-github
  --layer-labels / --no-layer-labels
  --layer-project / --no-layer-project
  --layer-ci / --no-layer-ci
  --layer-hooks / --no-layer-hooks
  --layer-release / --no-layer-release

Behaviour
  --yes                         accept every default, never ask
  --print                       list the files without writing them
  --force                       new: write into a non-empty directory
                                configure: replace files that already exist
  --init-git                    new: run git init and install the hooks
  --apply                       upgrade: write the changes (dry run by default)
  --check                       upgrade: exit 2 when anything is pending
  --field <key=value>           upgrade: answer a question added by this version
  --json                        machine-readable summary where supported

In a terminal, new and configure ask the questionnaire, offering the default of
every answer. Press enter to accept it, or a single dash to clear it. --yes, a
non-interactive shell, or an explicit flag for that answer skips the question.

Exit codes
  0  success
  1  an error the user can fix
  2  conflicts, or pending changes under --check
`;

function summarise(result, json) {
  if (!json) return;
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  const { command, args, flags, fields } = parsed;

  if (flags.help === true || command === 'help') {
    process.stdout.write(HELP);
    return 0;
  }
  if (flags.version === true || command === 'version') {
    process.stdout.write(`${pkg.version}\n`);
    return 0;
  }

  assertFlagsFor(command, flags);
  if (Object.keys(fields).length > 0 && command !== 'upgrade') {
    throw new ArgError(`--field belongs to upgrade, not \`${command}\``);
  }

  const baseVersion = pkg.version;

  const wantsQuestions =
    process.stdin.isTTY === true &&
    flags.yes !== true &&
    flags.print !== true &&
    (command === 'new' || command === 'configure');

  let rl = null;
  let ask = null;
  if (wantsQuestions) {
    rl = createInterface({ input: process.stdin, output: process.stdout });
    ask = createAsker((prompt) => rl.question(prompt));
  }

  try {
    return await dispatch({ command, args, flags, fields, baseVersion, ask });
  } finally {
    rl?.close();
  }
}

async function dispatch({ command, args, flags, fields, baseVersion, ask }) {
  if (command === 'new') {
    const result = await runNew({ args, flags, baseVersion, ask });
    summarise(result, flags.json);
    return 0;
  }

  if (command === 'configure') {
    const result = await runConfigure({ args, flags, baseVersion, ask });
    summarise(result, flags.json);
    return 0;
  }

  if (command === 'upgrade') {
    const result = await runUpgrade({ args, flags, fields, baseVersion });
    summarise({ ...result, actions: result.actions, conflicts: result.conflicts }, flags.json);
    if (result.conflicts.length > 0) return 2;
    if (flags.check === true && result.pending.length > 0) return 2;
    return 0;
  }

  process.stderr.write(`unknown command: ${command}\n\n${HELP}`);
  return 1;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    if (error instanceof ArgError || error instanceof RenderError || error instanceof ManifestError || error instanceof PlanError) {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    }
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
