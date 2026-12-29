import type { LayoutDocument } from './types';

/**
 * A layout document as profile-layer settings (PLAN 27): the tree
 * persists through the existing settings record —
 * `general.declarativeLayout` is already in the persisted-keys
 * allowlist (localStorage + Postgres per account) and, as a
 * theme-managed key, is captured/restored per profile on switch —
 * alongside the document's non-structural settings. The inverse of
 * `layoutDocumentFromProfileLayer` for an explicit tree: feeding
 * these settings back as a layer resolves to the same document.
 * Pure; the returned record is plain JSON data.
 */
export function profileSettingsFromLayoutDocument(
  document: LayoutDocument,
): Record<string, unknown> {
  return {
    ...document.settings,
    'general.declarativeLayout': JSON.parse(JSON.stringify(document)) as Record<string, unknown>,
  };
}
