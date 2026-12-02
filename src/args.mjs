const SHORT = new Map([
  ['-h', 'help'],
  ['-v', 'version'],
]);

const BOOLEANS = new Set([
  'help',
  'version',
  'yes',
  'force',
  'print',
  'apply',
  'check',
  'init-git',
  'json',
  'quiet',
]);

export class ArgError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ArgError';
  }
}

/**
 * A small, predictable parser. Two rules keep it honest:
 * a flag listed in BOOLEANS never swallows the next argument, and anything
 * else that looks like `--name` takes the next non-flag token as its value.
 */
export function parseArgs(argv) {
  const flags = {};
  const fields = {};
  const positional = [];

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === '--') {
      positional.push(...argv.slice(index + 1));
      break;
    }

    if (token.startsWith('--')) {
      let name = token.slice(2);
      let value;

      const equals = name.indexOf('=');
      if (equals !== -1) {
        value = name.slice(equals + 1);
        name = name.slice(0, equals);
      }

      if (name.startsWith('no-') && value === undefined) {
        flags[name.slice(3)] = false;
        continue;
      }

      if (name === 'field') {
        const pair = value ?? argv[++index];
        if (!pair || !pair.includes('=')) {
          throw new ArgError('--field needs key=value');
        }
        const splitAt = pair.indexOf('=');
        fields[pair.slice(0, splitAt)] = pair.slice(splitAt + 1);
        continue;
      }

      if (value !== undefined) {
        flags[name] = value;
        continue;
      }

      if (BOOLEANS.has(name)) {
        flags[name] = true;
        continue;
      }

      const next = argv[index + 1];
      if (next !== undefined && !next.startsWith('-')) {
        flags[name] = next;
        index += 1;
      } else {
        flags[name] = true;
      }
      continue;
    }

    if (token.startsWith('-') && token.length > 1) {
      const name = SHORT.get(token);
      if (!name) {
        throw new ArgError(`unknown option ${token}`);
      }
      flags[name] = true;
      continue;
    }

    positional.push(token);
  }

  const command = positional[0] ?? (flags.version ? 'version' : 'help');

  return { command, args: positional.slice(1), flags, fields, positional };
}

export function hasFlag(flags, name) {
  return flags[name] === true;
}
