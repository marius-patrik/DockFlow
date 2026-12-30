import { applyMathScripts } from './apply-math-scripts';
import type { AutoCorrectEdit, AutoCorrectOptions } from './autocorrect';
import { correctWord } from './correct-word';
import { isSentenceStart } from './is-sentence-start';

/**
 * As-you-type correction for the word just completed before the
 * cursor (trigger character not included). Null = no change.
 */
export function autoCorrectBeforeCursor(
  textBefore: string,
  options: AutoCorrectOptions,
): AutoCorrectEdit | null {
  const match = textBefore.match(/([^\s]+)$/);
  if (!match?.[1]) return null;
  const token = match[1];
  // Split trailing punctuation the user may have typed before space.
  const punct = token.match(/^(.*?)([.,;:!?)\]]*)$/);
  const word = punct?.[1] ?? token;
  const tail = punct?.[2] ?? '';
  if (!word) return null;
  const beforeWord = textBefore.slice(0, textBefore.length - token.length);
  let corrected = correctWord(word, options, isSentenceStart(beforeWord, options));
  if (options.mathAutoCorrect) corrected = applyMathScripts(corrected);
  if (corrected === word) return null;
  return { fromEnd: token.length, text: corrected + tail };
}
