import { POS_LEXICON } from './view';

/** Heuristic part-of-speech tag for Immersive Reader highlighting. */
export function partOfSpeech(word: string): string {
  const w = word.toLowerCase().replace(/[^a-záéíóúýčďľňšťžäô]/g, '');
  if (!w) return 'other';
  if (POS_LEXICON[w]) return POS_LEXICON[w];
  if (/(ly|ne|ovo)$/.test(w) && w.length > 4) return 'adverb';
  if (/(ing|ed|es|s)$/.test(w) && w.length > 4) return 'verb';
  if (/(ous|ful|less|ive|al|ic|ný|ná|né)$/.test(w)) return 'adjective';
  return 'noun';
}
