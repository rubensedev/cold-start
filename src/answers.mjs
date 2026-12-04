import { readFile } from 'node:fs/promises';
import { QUESTIONS } from './questions.mjs';

/**
 * Translate CLI flags into answers. Flag names are the question flags, so
 * `--default-branch` answers the `defaultBranch` question and
 * `--layer-docs` / `--no-layer-docs` toggles that one layer.
 */
export function answersFromFlags(flags = {}) {
  const answers = {};
  const layers = {};

  for (const question of QUESTIONS) {
    if (question.layer) {
      const value = flags[`layer-${question.layer}`];
      if (value === true || value === false) {
        layers[question.layer] = value;
      }
      continue;
    }
    const value = flags[question.flag];
    if (value === undefined || value === true || value === false) continue;
    answers[question.id] = String(value);
  }

  if (Object.keys(layers).length > 0) {
    answers.layers = layers;
  }
  return answers;
}

export async function readConfigFile(path) {
  if (!path) return {};
  const text = await readFile(path, 'utf8');
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${path}: expected a JSON object`);
  }
  return parsed;
}

/**
 * Precedence: config file, then flags, then defaults. A flag always wins,
 * because it is the most explicit thing the caller typed.
 */
export function mergeAnswers(config, fromFlags) {
  return {
    ...config,
    ...fromFlags,
    layers: { ...(config.layers ?? {}), ...(fromFlags.layers ?? {}) },
  };
}
