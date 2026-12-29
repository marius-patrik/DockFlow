/**
 * The resolved profile-stack base carried inside a settings record
 * (`appearance.profileState.base`): the layer values user overrides
 * diff against. Junk-tolerant — anything malformed reads as no stack.
 */
export function extractProfileBase(
  values: Record<string, unknown>,
): Record<string, unknown> {
  const state = values['appearance.profileState'];
  if (typeof state !== 'object' || state === null) return {};
  const base = (state as { base?: unknown }).base;
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return {};
  return base as Record<string, unknown>;
}
