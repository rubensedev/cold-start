#!/usr/bin/env node
/**
 * Documentation checker. Three rules, no dependencies:
 *   1. every Markdown file under the configured root is linked from the router;
 *   2. every relative link in every document points at a file that exists;
 *   3. the router itself exists.
 *
 * Absolute URLs, mail links, in-page anchors and site-absolute paths are not
 * repository paths, so they are skipped rather than reported.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize, relative, resolve } from 'node:path';

const CONFIG_FILE = 'docs-check.config.json';
const FENCES = /^[ \t]*```[^\n]*\n[\s\S]*?^[ \t]*```[ \t]*$/gm;
const INLINE_LINK = /\[[^\]]*\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/g;
const REFERENCE_LINK = /^[ \t]*\[[^\]]+\]:[ \t]*(\S+)/gm;

function toPosix(path) {
  return path.split('\\').join('/');
}

function printHelp() {
  process.stdout.write(`Usage: node tools/check-docs.mjs [--config <file>] [--json]

  --config <file>  configuration file, default ${CONFIG_FILE}
  --json           machine-readable output
`);
}

function parseCli(argv) {
  const options = { config: CONFIG_FILE, json: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') {
      options.json = true;
    } else if (arg === '--config') {
      options.config = argv[index + 1];
      index += 1;
    } else if (arg.startsWith('--config=')) {
      options.config = arg.slice('--config='.length);
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  if (!options.config) {
    throw new Error('--config needs a file');
  }
  return options;
}

function isIgnored(relPath, ignore) {
  return ignore.some((prefix) => {
    const clean = toPosix(prefix).replace(/\/$/, '');
    return relPath === clean || relPath.startsWith(`${clean}/`);
  });
}

function walk(rootDir, ignore) {
  const found = [];
  const visit = (dir) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = join(dir, entry.name);
      const relPath = toPosix(relative(process.cwd(), full));
      if (isIgnored(relPath, ignore)) continue;
      if (entry.isDirectory()) visit(full);
      else if (entry.name.toLowerCase().endsWith('.md')) found.push(relPath);
    }
  };
  visit(resolve(process.cwd(), rootDir));
  return found;
}

function stripCode(text) {
  return text.replace(FENCES, '');
}

function resolveTarget(target, fromFile) {
  const withoutFragment = target.split('#')[0].split('?')[0].trim();
  if (!withoutFragment) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(withoutFragment)) return null;
  if (withoutFragment.startsWith('/')) return null;
  if (withoutFragment.startsWith('<') && withoutFragment.endsWith('>')) {
    return resolveTarget(withoutFragment.slice(1, -1), fromFile);
  }
  const absolute = normalize(join(dirname(resolve(process.cwd(), fromFile)), withoutFragment));
  return toPosix(relative(process.cwd(), absolute));
}

function linksOf(text) {
  const body = stripCode(text);
  const targets = [];
  for (const match of body.matchAll(INLINE_LINK)) targets.push(match[1]);
  for (const match of body.matchAll(REFERENCE_LINK)) targets.push(match[1]);
  return targets;
}

function resolvedLinksOf(file) {
  const text = readFileSync(resolve(process.cwd(), file), 'utf8');
  return linksOf(text)
    .map((target) => ({ target, resolved: resolveTarget(target, file) }))
    .filter((link) => link.resolved !== null);
}

function report(problems, json) {
  if (json) {
    process.stdout.write(`${JSON.stringify({ ok: problems.length === 0, problems }, null, 2)}\n`);
  } else if (problems.length === 0) {
    process.stdout.write('docs check: ok\n');
  } else {
    for (const problem of problems) process.stdout.write(`${problem.file}: ${problem.message}\n`);
    process.stdout.write(`docs check: ${problems.length} problem(s)\n`);
  }
  process.exit(problems.length === 0 ? 0 : 1);
}

function main() {
  const options = parseCli(process.argv.slice(2));
  const configPath = resolve(process.cwd(), options.config);
  if (!existsSync(configPath)) {
    report([{ file: options.config, message: 'configuration file not found' }], options.json);
    return;
  }

  let config;
  try {
    config = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch (error) {
    report([{ file: options.config, message: `invalid JSON (${error.message})` }], options.json);
    return;
  }

  const root = toPosix(config.root ?? 'docs');
  const router = toPosix(config.router ?? `${root}/index.md`);
  const ignore = Array.isArray(config.ignore) ? config.ignore : [];
  const problems = [];

  if (!existsSync(resolve(process.cwd(), root))) {
    report([{ file: root, message: 'documentation root does not exist' }], options.json);
    return;
  }
  if (!existsSync(resolve(process.cwd(), router))) {
    report([{ file: router, message: 'router document does not exist' }], options.json);
    return;
  }

  const documents = walk(root, ignore);
  const registered = new Set(resolvedLinksOf(router).map((link) => link.resolved));

  for (const document of documents) {
    if (document === router) continue;
    if (!registered.has(document)) {
      problems.push({ file: document, message: `is not registered in ${router}` });
    }
  }

  for (const document of [router, ...documents.filter((entry) => entry !== router)]) {
    for (const link of resolvedLinksOf(document)) {
      if (!existsSync(resolve(process.cwd(), link.resolved)) && !existsSync(join(process.cwd(), link.resolved))) {
        problems.push({ file: document, message: `links to a missing file: ${link.target}` });
      }
    }
  }

  report(problems, options.json);
}

try {
  main();
} catch (error) {
  process.stderr.write(`docs check failed: ${error.message}\n`);
  process.exit(1);
}
