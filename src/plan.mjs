import { normalizePath } from './manifest.mjs';
import { build as buildDocs } from './layers/docs.mjs';
import { build as buildAgents } from './layers/agents.mjs';
import { build as buildGithub } from './layers/github.mjs';
import { build as buildLabels } from './layers/labels.mjs';
import { build as buildProject } from './layers/project.mjs';
import { build as buildBranches } from './layers/branches.mjs';
import { build as buildCi } from './layers/ci.mjs';
import { build as buildHooks } from './layers/hooks.mjs';
import { build as buildRelease } from './layers/release.mjs';

export class PlanError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PlanError';
  }
}

/**
 * Layer id -> builder. Every builder receives `{ answers, add }` and registers
 * the files it owns. Order matters only for the collision message.
 */
export const LAYER_BUILDERS = {
  docs: buildDocs,
  agents: buildAgents,
  github: buildGithub,
  labels: buildLabels,
  project: buildProject,
  branches: buildBranches,
  ci: buildCi,
  hooks: buildHooks,
  release: buildRelease,
};

/**
 * Turn an answer set into the exact file list the scaffold will write.
 * Pure: no filesystem access, which is what makes the plan testable and makes
 * `--dry-run` honest.
 */
export function buildPlan(answers, { baseVersion, builders = LAYER_BUILDERS } = {}) {
  if (!baseVersion) {
    throw new PlanError('a plan needs the base version it is generated from');
  }

  const files = new Map();
  const owners = new Map();
  const enabled = [];

  const add = (layerId, repoRelativePath, content) => {
    const path = normalizePath(repoRelativePath);
    if (path.startsWith('/') || path.includes('..')) {
      throw new PlanError(`${layerId}: "${path}" must be a repository-relative path`);
    }
    const previous = owners.get(path);
    if (previous) {
      throw new PlanError(`"${path}" is claimed by both "${previous}" and "${layerId}"`);
    }
    owners.set(path, layerId);
    files.set(path, content);
  };

  for (const [layerId, builder] of Object.entries(builders)) {
    if (!answers.layers?.[layerId]) continue;
    if (typeof builder !== 'function') {
      throw new PlanError(`layer "${layerId}" has no builder`);
    }
    builder({ answers, add });
    enabled.push(layerId);
  }

  return { baseVersion, answers, files, owners, layers: enabled };
}

export function planPaths(plan) {
  return [...plan.files.keys()].sort();
}

export function planLayerOf(plan, path) {
  return plan.owners.get(normalizePath(path));
}
