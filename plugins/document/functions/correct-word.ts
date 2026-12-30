import {
  type AutoCorrectOptions,
  BUILTIN_REPLACEMENTS,
  DAYS,
  MATH_REPLACEMENTS,
} from './autocorrect';
import { isException } from './autocorrect-is-exception';
import { isLetter } from './autocorrect-is-letter';

function matchCase(source: string, replacement: string): string {
  if (source.length > 1 && source === source.toUpperCase() && source !== source.toLowerCase()) {
    return replacement.toUpperCase();
  }
  if (source[0] && source[0] === source[0].toUpperCase() && isLetter(source[0])) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/** Correct one completed word (no surrounding punctuation). */
export function correctWord(
  word: string,
  options: AutoCorrectOptions,
  sentenceStart: boolean,
): string {
  if (!word || isException(word, options)) return word;
  let result = word;
  if (options.replaceTextAsYouType) {
    const table = { ...BUILTIN_REPLACEMENTS, ...options.replacements };
    const hit = table[result] ?? table[result.toLowerCase()];
    if (hit !== undefined) result = matchCase(word, hit);
  }
  if (options.mathAutoCorrect && MATH_REPLACEMENTS[result]) {
    result = MATH_REPLACEMENTS[result] ?? result;
  }
  // Accidental cAPS LOCK: tHE -> The, hELLO -> Hello.
  if (
    options.accidentalCapsLock &&
    result.length > 1 &&
    isLetter(result[0] ?? '') &&
    result[0] === result[0]?.toLowerCase() &&
    result.slice(1) === result.slice(1).toUpperCase() &&
    result.slice(1) !== result.slice(1).toLowerCase()
  ) {
    result = result.charAt(0).toUpperCase() + result.slice(1).toLowerCase();
    return result;
  }
  // TWo INitial capitals -> Two Initial.
  if (
    options.twoInitialCapitals &&
    result.length > 2 &&
    result[0] === result[0]?.toUpperCase() &&
    result[1] === result[1]?.toUpperCase() &&
    isLetter(result[1] ?? '') &&
    result.slice(2) === result.slice(2).toLowerCase() &&
    result.slice(2) !== result.slice(2).toUpperCase()
  ) {
    result = result.charAt(0) + result.charAt(1).toLowerCase() + result.slice(2);
  }
  if (options.capitalizeDays && DAYS.includes(result.toLowerCase())) {
    result = result.charAt(0).toUpperCase() + result.slice(1).toLowerCase();
  }
  if (options.capitalizeSentences && sentenceStart && /\p{Script=Latin}/u.test(result[0] ?? '')) {
    result = result.charAt(0).toUpperCase() + result.slice(1);
  }
  return result;
}
