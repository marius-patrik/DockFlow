import { normalizeSearchText } from '@dockflow/lib/palette/normalize-search-text';

/**
 * Matched-character ranges for quick-pick / quick-open row highlights
 * (VS Code parity §1/§18: the list highlights what the query matched).
 * Pure, so the palette, quick open and any other fuzzy list render the
 * same highlight the ranking scored.
 *
 * Matching folds exactly like `fuzzyScore` (case + diacritics via
 * `normalizeSearchText`), so a row highlights iff it ranked: `null`
 * for a non-subsequence query, `[]` for the empty resting query. The
 * alignment is the best-scoring one (word-boundary starts and
 * consecutive runs win, gaps cost, and a tight run outweighs a distant
 * boundary), not the greedy first occurrence — "set" highlights the
 * "Set" of "Reset Settings", not the scattered letters of "Reset".
 * Ranges are UTF-16 offsets into the original label (end exclusive),
 * sorted and merged, ready to slice into highlighted/plain segments.
 * A label character that folds to several search characters
 * (`ß` → `ss`) highlights as the one original character.
 */
export interface FuzzyMatchRange {
  start: number;
  end: number;
}

interface FoldedLabel {
  characters: string[];
  originStart: number[];
  originEnd: number[];
}

/**
 * Fold the label character by character, remembering which original
 * span each folded character came from (folding can expand `ß` to
 * `ss` or drop a combining mark entirely).
 */
function foldLabel(label: string): FoldedLabel {
  const folded: FoldedLabel = { characters: [], originStart: [], originEnd: [] };
  let offset = 0;
  for (const character of label) {
    const foldedCharacter = normalizeSearchText(character);
    if (foldedCharacter === '') {
      // A combining mark belongs to the character before it; keep it
      // inside that character's highlight instead of orphaning it at
      // the start of the next plain segment.
      for (
        let index = folded.originEnd.length - 1;
        index >= 0 && folded.originEnd[index] === offset;
        index--
      ) {
        folded.originEnd[index] = offset + character.length;
      }
    } else {
      for (const part of foldedCharacter) {
        folded.characters.push(part);
        folded.originStart.push(offset);
        folded.originEnd.push(offset + character.length);
      }
    }
    offset += character.length;
  }
  return folded;
}

/**
 * Best-scoring alignment of the needle in the folded label, as folded
 * character indices, or null when the needle is not a subsequence.
 * Dynamic programming over (needle index, label index): a match
 * scores for itself, for starting a word and for continuing a run,
 * and pays for the gap since the previous match (capped, so a far
 * match is not punished without bound).
 */
function alignRow(
  character: string,
  haystack: string[],
  previousScores: number[] | null,
): { scores: number[]; pointers: number[] } {
  const width = haystack.length;
  const scores = new Array<number>(width).fill(Number.NEGATIVE_INFINITY);
  const pointers = new Array<number>(width).fill(-1);
  // Best previous score at least 11 positions back (gap penalty is
  // capped at 10, so anything further back costs the same).
  let farBest = Number.NEGATIVE_INFINITY;
  let farBestIndex = -1;
  for (let j = 0; j < width; j++) {
    const farIndex = j - 11;
    if (
      previousScores &&
      farIndex >= 0 &&
      (previousScores[farIndex] ?? Number.NEGATIVE_INFINITY) > farBest
    ) {
      farBest = previousScores[farIndex] ?? Number.NEGATIVE_INFINITY;
      farBestIndex = farIndex;
    }
    if (haystack[j] !== character) continue;
    const atWordBoundary = j === 0 || /[\s\-_/.:›]/.test(haystack[j - 1] ?? '');
    const charScore = 10 + (atWordBoundary ? 15 : 0);
    if (!previousScores) {
      scores[j] = charScore - Math.min(j, 10);
      continue;
    }
    let best = Number.NEGATIVE_INFINITY;
    let bestIndex = -1;
    if (farBestIndex >= 0) {
      best = farBest - 10;
      bestIndex = farBestIndex;
    }
    for (let k = Math.max(0, j - 10); k <= j - 2; k++) {
      const candidate = (previousScores[k] ?? Number.NEGATIVE_INFINITY) - (j - k - 1);
      if (candidate >= best) {
        best = candidate;
        bestIndex = k;
      }
    }
    const consecutive =
      j > 0 ? (previousScores[j - 1] ?? Number.NEGATIVE_INFINITY) + 30 : Number.NEGATIVE_INFINITY;
    if (consecutive >= best) {
      best = consecutive;
      bestIndex = j - 1;
    }
    if (bestIndex >= 0 && Number.isFinite(best)) {
      scores[j] = charScore + best;
      pointers[j] = bestIndex;
    }
  }
  return { scores, pointers };
}

function alignNeedle(needle: string[], haystack: string[]): number[] | null {
  let previousScores: number[] | null = null;
  const backpointers: number[][] = [];
  for (const character of needle) {
    const row = alignRow(character, haystack, previousScores);
    backpointers.push(row.pointers);
    previousScores = row.scores;
  }

  let endIndex = -1;
  let endScore = Number.NEGATIVE_INFINITY;
  for (let j = 0; j < haystack.length; j++) {
    const score = previousScores?.[j] ?? Number.NEGATIVE_INFINITY;
    if (score > endScore) {
      endScore = score;
      endIndex = j;
    }
  }
  if (endIndex < 0 || !Number.isFinite(endScore)) return null;

  const matched: number[] = [];
  for (let i = needle.length - 1, j = endIndex; i >= 0; i--) {
    matched.push(j);
    j = backpointers[i]?.[j] ?? -1;
  }
  return matched.reverse();
}

export function fuzzyMatchRanges(query: string, label: string): FuzzyMatchRange[] | null {
  const needle = normalizeSearchText(query.trim());
  if (needle === '') return [];

  const folded = foldLabel(label);
  const matched = alignNeedle([...needle], folded.characters);
  if (matched === null) return null;

  const ranges: FuzzyMatchRange[] = [];
  for (const index of matched) {
    const start = folded.originStart[index] ?? 0;
    const end = folded.originEnd[index] ?? start;
    const last = ranges[ranges.length - 1];
    if (last && start <= last.end) {
      last.end = Math.max(last.end, end);
    } else {
      ranges.push({ start, end });
    }
  }
  return ranges;
}
