const TOKEN = /(?<!\$)\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
const LEFTOVER = /(?<!\$)\{\{\s*[a-zA-Z0-9_.-]+\s*\}\}/;

export class RenderError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RenderError';
  }
}

/**
 * Replace every {{variable}} in a template. Throws rather than leaving a
 * placeholder behind, because a shipped file with {{name}} in it is a defect
 * that no later step would catch.
 */
export function render(text, vars = {}, { file = '<inline>' } = {}) {
  const out = String(text).replace(TOKEN, (_match, key) => {
    const value = vars[key];
    if (value === undefined || value === null) {
      throw new RenderError(`${file}: no value for {{${key}}}`);
    }
    return String(value);
  });

  const leftover = out.match(LEFTOVER);
  if (leftover) {
    throw new RenderError(`${file}: unresolved placeholder ${leftover[0]}`);
  }

  return out;
}

export function renderDeep(value, vars, options) {
  if (typeof value === 'string') {
    return render(value, vars, options);
  }
  if (Array.isArray(value)) {
    return value.map((item) => renderDeep(item, vars, options));
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([key, item]) => [key, renderDeep(item, vars, options)]);
    return Object.fromEntries(entries);
  }
  return value;
}
