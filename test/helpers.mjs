import { mkdtemp, rm, readdir, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function withTempDir(run) {
  const dir = await mkdtemp(join(tmpdir(), 'hot-start-gh-test-'));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function listFiles(root, prefix = '') {
  const entries = await readdir(join(root, prefix), { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await listFiles(root, relPath)));
    } else {
      files.push(relPath);
    }
  }
  return files;
}

export async function readText(root, relPath) {
  return readFile(join(root, relPath), 'utf8');
}

export async function exists(root, relPath) {
  try {
    await stat(join(root, relPath));
    return true;
  } catch {
    return false;
  }
}
