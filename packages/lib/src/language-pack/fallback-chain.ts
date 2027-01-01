/**
 * Language fallback chain + first-run discovery (PLAN rows 85/86,
 * plan §4.3 layer 5 / §4.4): progressive BCP-47 truncation
 * (`zh-Hant-TW -> zh-Hant -> zh`), then each serving pack's declared
 * `dockflow.localization.fallback` (itself truncated), then English
 * source. Discovery matches the browser's preferred list against
 * built-in + installed pack languages the same way.
 * Form follows function.
 */

import type { LanguagePack } from './language-pack-types';

/** `sk-SK` -> ['sk-SK', 'sk']; underscores normalise to hyphens. */
export function truncateLanguageId(languageId: string): string[] {
  const parts = languageId.replace(/_/g, '-').split('-').filter(Boolean);
  const chain: string[] = [];
  for (let length = parts.length; length >= 1; length -= 1) {
    chain.push(parts.slice(0, length).join('-'));
  }
  return chain;
}

function pushUnique(chain: string[], ids: string[]): void {
  for (const id of ids) {
    if (!chain.some((entry) => entry.toLowerCase() === id.toLowerCase())) chain.push(id);
  }
}

/**
 * Ordered fallback chain for `languageId` given installed packs:
 * truncation of the id, declared fallbacks of enabled packs serving
 * any step of it (later packs first, matching §4.3 layering), then
 * the English source locale.
 */
export function languageFallbackChain(languageId: string, packs: LanguagePack[] = []): string[] {
  const chain = truncateLanguageId(languageId);
  const serving = packs.filter(
    (pack) =>
      pack.enabled &&
      pack.manifest.contributes.localizations.some((localization) =>
        chain.some(
          (step) =>
            step.toLowerCase() ===
            (truncateLanguageId(localization.languageId).at(-1) as string).toLowerCase(),
        ),
      ),
  );
  for (const pack of [...serving].reverse()) {
    for (const fallback of pack.manifest.dockflow?.localization?.fallback ?? []) {
      pushUnique(chain, truncateLanguageId(fallback));
    }
  }
  pushUnique(chain, ['en']);
  return chain;
}

/**
 * Best available language for a preferred list (navigator.languages):
 * exact id, then progressive truncation, per preferred entry in
 * order; undefined when nothing matches (caller uses English).
 */
export function matchPreferredLanguage(
  preferred: readonly string[],
  available: readonly string[],
): string | undefined {
  const byLower = new Map(available.map((code) => [code.toLowerCase(), code]));
  for (const want of preferred) {
    for (const step of truncateLanguageId(want)) {
      const hit = byLower.get(step.toLowerCase());
      if (hit) return hit;
    }
  }
  return undefined;
}
