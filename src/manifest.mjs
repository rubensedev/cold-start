import { createHash } from 'node:crypto';

export const MANIFEST_FILE = 'hot-start-gh.json';
export const STATE_DIR = '.hot-start-gh';
export const BASELINE_DIR = '.hot-start-gh/baseline';

const HASH = /^[0-9a-f]{64}$/;

export class ManifestError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ManifestError';
  }
}

export function hash(content) {
  // Git can rewrite line endings on checkout, so a hash of the bytes on disk
  // says more about the platform than about the content. The recorded hash of
  // a managed file must survive a clone on another machine.
  const normalized = String(content).replace(/\r\n/g, '\n');
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export function normalizePath(path) {
  return String(path).replace(/\\/g, '/').replace(/^\.\//, '');
}

export function buildManifest({ version, answers, files, generatedAt }) {
  if (!version) {
    throw new ManifestError('a manifest needs the base version that produced it');
  }
  const managed = {};
  for (const path of [...files.keys()].sort()) {
    managed[normalizePath(path)] = hash(files.get(path));
  }
  return {
    baseVersion: version,
    generatedAt: generatedAt ?? new Date().toISOString(),
    answers,
    managed,
  };
}

export function serializeManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function parseManifest(text, { file = MANIFEST_FILE } = {}) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new ManifestError(`${file}: not valid JSON (${error.message})`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ManifestError(`${file}: expected an object`);
  }
  if (typeof parsed.baseVersion !== 'string' || !parsed.baseVersion) {
    throw new ManifestError(`${file}: missing "baseVersion"`);
  }
  if (!parsed.answers || typeof parsed.answers !== 'object' || Array.isArray(parsed.answers)) {
    throw new ManifestError(`${file}: missing "answers"`);
  }
  if (!parsed.managed || typeof parsed.managed !== 'object' || Array.isArray(parsed.managed)) {
    throw new ManifestError(`${file}: missing "managed"`);
  }
  for (const [path, value] of Object.entries(parsed.managed)) {
    if (typeof value !== 'string' || !HASH.test(value)) {
      throw new ManifestError(`${file}: managed entry "${path}" is not a sha256 hash`);
    }
    if (path.includes('\\')) {
      throw new ManifestError(`${file}: managed entry "${path}" must use forward slashes`);
    }
  }
  return parsed;
}
