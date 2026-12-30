import { normalizeSearchText } from '@dockflow/lib/palette/normalize-search-text';
import { EXTRA_FOLDS } from '@dockflow/lib/settings-search/query-tokens';

/** Shared normalisation for queries and haystacks; keep both sides equal. */
export function normalizeSettingSearchText(text: string): string {
  return normalizeSearchText(text).replace(/[ßæœøłđðþŋħı]/g, (ch) => EXTRA_FOLDS[ch] ?? ch);
}
