import { ArgError } from './args.mjs';

/**
 * The interactive questionnaire, kept out of the entry point so the answer
 * parsing can be tested with a scripted reader instead of a real terminal.
 *
 * Enter accepts the default, a single dash clears it, and nothing else is
 * guessed: an answer outside a select is refused rather than silently replaced.
 */
export function label(question, current) {
  if (question.type === 'confirm') {
    return `${question.prompt}? ${current === false ? '[y/N]' : '[Y/n]'} `;
  }
  if (question.type === 'select') {
    return `${question.prompt} (${question.choices.join('/')})${current ? ` [${current}]` : ''} `;
  }
  return `${question.prompt}${current ? ` [${current}]` : ''} `;
}

export function createAsker(read) {
  return async (question, current) => {
    const raw = String(await read(label(question, current))).trim();
    if (raw === '') return current;
    if (raw === '-') return '';
    if (question.type === 'confirm') return !/^n(o)?$/i.test(raw);
    if (question.type === 'select') {
      if (!question.choices.includes(raw)) {
        throw new ArgError(`${question.id}: "${raw}" is not one of ${question.choices.join(', ')}`);
      }
      return raw;
    }
    return raw;
  };
}
