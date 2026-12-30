import { normalizeLanguage } from './normalize-language';
import type { ProviderSubtitleResult } from './part-02';

export function rankProviderResults(
  results: ProviderSubtitleResult[],
  preferredLanguages: string[] = [],
  preferSdh = false,
): ProviderSubtitleResult[] {
  const preferred = preferredLanguages.map((l) => normalizeLanguage(l)).filter(Boolean) as string[];
  const score = (result: ProviderSubtitleResult) => {
    let value = 0;
    if (result.hashMatch) value += 1000;
    const at = preferred.indexOf(normalizeLanguage(result.language) ?? '');
    if (at >= 0) value += 200 - at * 20;
    value += Math.min(100, Math.log10(result.downloads + 1) * 25);
    value += result.rating * 5;
    if (result.hearingImpaired) value += preferSdh ? 15 : -15;
    if (result.foreignPartsOnly) value -= 40;
    return value;
  };
  return [...results].sort((a, b) => score(b) - score(a));
}
