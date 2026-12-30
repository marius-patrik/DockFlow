import { applyMathScripts } from './apply-math-scripts';
import { type AutoCorrectOptions, MATH_REPLACEMENTS } from './autocorrect';
import { correctWord } from './correct-word';
import { isSentenceStart } from './is-sentence-start';

/** Whole-text AutoCorrect (AutoFormat Document's text pass). */
export function autoCorrectText(text: string, options: AutoCorrectOptions): string {
  let result = text;
  // Symbol sequences first (not word-boundary dependent).
  if (options.replaceTextAsYouType) {
    result = result
      .replace(/\(c\)/gi, '©')
      .replace(/\(r\)/gi, '®')
      .replace(/\(tm\)/gi, '™')
      .replace(/\.\.\./g, '…')
      .replace(/-->/g, '→')
      .replace(/<--/g, '←')
      .replace(/\b1\/2\b/g, '½')
      .replace(/\b1\/4\b/g, '¼')
      .replace(/\b3\/4\b/g, '¾')
      .replace(/(\d)\s*--\s*(\d)/g, '$1–$2')
      .replace(/\s--\s/g, ' — ')
      .replace(/"([^"\n]+)"/g, '“$1”')
      .replace(/'([^'\n]+)'/g, '‘$1’')
      .replace(/(\w)'(\w)/g, '$1’$2');
  }
  if (options.mathAutoCorrect) {
    result = result.replace(/\\[A-Za-z]+/g, (name) => MATH_REPLACEMENTS[name] ?? name);
    result = result.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠');
    result = applyMathScripts(result);
  }
  // Word-by-word pass with sentence context.
  result = result.replace(/[\p{L}][\p{L}'’-]*/gu, (word, offset: number, whole: string) => {
    return correctWord(word, options, isSentenceStart(whole.slice(0, offset), options));
  });
  return result;
}
