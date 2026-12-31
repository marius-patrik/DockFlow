import { isSubtitleFileName } from './is-subtitle-file-name';
import { normalizeLanguage } from './normalize-language';
import type { SubtitleCandidate } from './part-01';
import { stem } from './stem';

/**
 * Rank external subtitle files beside a media file: exact stem match,
 * stem + language/forced/SDH suffixes, then same-directory files whose
 * name contains the media stem. Preferred languages break ties.
 */
export function rankAutoLoadCandidates(
  mediaName: string,
  fileNames: string[],
  preferredLanguages: string[] = [],
): SubtitleCandidate[] {
  const mediaStem = stem(mediaName).toLowerCase();
  const preferred = preferredLanguages.map((l) => normalizeLanguage(l)).filter(Boolean) as string[];
  const candidates: SubtitleCandidate[] = [];
  for (const name of fileNames) {
    if (!isSubtitleFileName(name)) continue;
    const base = stem(name);
    const lower = base.toLowerCase();
    let score = -1;
    let suffix = '';
    if (lower === mediaStem) score = 100;
    else if (
      lower.startsWith(`${mediaStem}.`) ||
      lower.startsWith(`${mediaStem}-`) ||
      lower.startsWith(`${mediaStem}_`)
    ) {
      score = 90;
      suffix = lower.slice(mediaStem.length + 1);
    } else if (lower.includes(mediaStem)) score = 40;
    if (score < 0) continue;
    const tokens = suffix.split(/[.\-_ ]+/).filter(Boolean);
    const forced = tokens.includes('forced') || tokens.includes('foreign');
    const sdh = tokens.includes('sdh') || tokens.includes('cc') || tokens.includes('hi');
    const language =
      tokens.map((t) => normalizeLanguage(t)).find((l) => l && !['cc', 'hi'].includes(l)) ?? null;
    if (language) {
      const at = preferred.indexOf(language);
      score += at >= 0 ? 20 - at * 2 : 2;
    }
    if (forced) score -= 5;
    candidates.push({ name, language, forced, sdh, score });
  }
  return candidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}
