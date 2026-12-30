/**
 * Document Review formatting restrictions (Word parity §9 Protect,
 * "Limit formatting to a selection of styles"): the pure engine behind
 * the restrict-editing pane's formatting section. Word's dialog offers
 * a per-style allow list plus two switches — block theme/scheme
 * switching and block Quick Style Set switching — and an AutoFormat
 * override. While restrictions are on, direct formatting is refused
 * and only allowed styles may be applied; enforcing over a document
 * that already uses disallowed styles needs those styles removed.
 *
 * This module is catalogue-agnostic: callers pass the style list
 * (`DOCUMENT_STYLES` plus custom styles satisfy `StyleRef`) and write
 * `toProtectAllowedStyles` into the existing protect settings
 * (`review.ts` `allowedStyles`, enforced by `canEdit` /
 * `canEditRestricted`). The pane UI and editor enforcement remain
 * separate checklist work; nothing here claims them.
 */

export interface StyleRef {
  id: string;
  kind?: string | undefined;
  hidden?: boolean | undefined;
  recommended?: boolean | undefined;
  latent?: boolean | undefined;
  basedOn?: string | null | undefined;
  linkedId?: string | null | undefined;
}

export interface FormattingRestrictions {
  enabled: boolean;
  allowedStyleIds: string[];
  blockThemeSwitching: boolean;
  blockQuickStyleSetSwitching: boolean;
  allowAutoFormatOverride: boolean;
}

export interface FormattingRestrictionIssue {
  code: string;
  message: string;
  styleId?: string;
}

export type FormattingPreset = 'all' | 'recommended' | 'in-use' | 'none';
export type FormattingSource = 'user' | 'autoformat';

export const MAX_ALLOWED_STYLES = 500;

const cleanIds = (values: unknown): string[] =>
  Array.isArray(values)
    ? [
        ...new Set(
          values
            .filter((v): v is string => typeof v === 'string')
            .map((v) => v.trim().slice(0, 120))
            .filter(Boolean),
        ),
      ].slice(0, MAX_ALLOWED_STYLES)
    : [];

/**
 * Junk-tolerant normalisation. Accepts the legacy protect-settings
 * shape (`allowedStyles`) as an alias for `allowedStyleIds`; a stored
 * allow list with no explicit `enabled` flag means restrictions were
 * on (that is the only state that writes one).
 */
export function normalizeFormattingRestrictions(raw: unknown): FormattingRestrictions {
  const r = (raw ?? {}) as Record<string, unknown>;
  const allowedStyleIds = cleanIds(r.allowedStyleIds ?? r.allowedStyles);
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : allowedStyleIds.length > 0,
    allowedStyleIds,
    blockThemeSwitching: r.blockThemeSwitching === true,
    blockQuickStyleSetSwitching: r.blockQuickStyleSetSwitching === true,
    allowAutoFormatOverride: r.allowAutoFormatOverride === true,
  };
}

export function formattingRestrictionIssues(
  settings: FormattingRestrictions,
  catalogue: readonly StyleRef[] = [],
): FormattingRestrictionIssue[] {
  const issues: FormattingRestrictionIssue[] = [];
  if (!settings.enabled) {
    if (settings.allowedStyleIds.length > 0)
      issues.push({
        code: 'allowed-styles-while-disabled',
        message:
          'An allow list is stored but formatting restrictions are off, so it restricts nothing.',
      });
    if (settings.blockThemeSwitching || settings.blockQuickStyleSetSwitching)
      issues.push({
        code: 'switch-blocks-while-disabled',
        message:
          'Theme / Quick Style Set switching blocks only apply while formatting restrictions are on.',
      });
    return issues;
  }
  if (settings.allowedStyleIds.length === 0)
    issues.push({
      code: 'no-allowed-styles',
      message:
        'Formatting restrictions are on with no allowed styles: every style application and all direct formatting is refused.',
    });
  if (catalogue.length > 0) {
    const byId = new Map(catalogue.map((style) => [style.id, style]));
    for (const styleId of settings.allowedStyleIds) {
      const style = byId.get(styleId);
      if (!style) {
        issues.push({
          code: 'unknown-allowed-style',
          message: `Allowed style ${styleId} is not in the style catalogue; it can never be applied.`,
          styleId,
        });
        continue;
      }
      if (style.hidden)
        issues.push({
          code: 'hidden-allowed-style',
          message: `Allowed style ${styleId} is hidden, so it never appears in the gallery or Styles pane.`,
          styleId,
        });
      // A linked paragraph/character pair applies as one style in Word;
      // allowing only one twin leaves the other application path refused.
      if (style.linkedId && !settings.allowedStyleIds.includes(style.linkedId))
        issues.push({
          code: 'linked-twin-not-allowed',
          message: `Allowed style ${styleId} is linked to ${style.linkedId}, which is not allowed.`,
          styleId,
        });
    }
  }
  return issues;
}

/**
 * The dialog's bulk selections. `all` and `recommended` skip hidden
 * styles (they are not offered for application); `in-use` keeps exactly
 * the styles the document already uses, hidden or not, so enforcing
 * never strips current formatting; `none` clears the list. Catalogue
 * order is preserved and unknown in-use ids are dropped by name of the
 * catalogue check, never silently invented.
 */
export function formattingPresetSelection(
  preset: FormattingPreset,
  catalogue: readonly StyleRef[],
  inUseStyleIds: readonly string[] = [],
): string[] {
  if (preset === 'none') return [];
  if (preset === 'in-use') {
    const inUse = new Set(cleanIds([...inUseStyleIds]));
    return catalogue.filter((style) => inUse.has(style.id)).map((style) => style.id);
  }
  return catalogue
    .filter((style) => !style.hidden && (preset === 'all' || style.recommended))
    .map((style) => style.id);
}

export function toggleAllowedStyle(
  settings: FormattingRestrictions,
  styleId: string,
): FormattingRestrictions {
  const id = styleId.trim();
  if (!id) return settings;
  const allowedStyleIds = settings.allowedStyleIds.includes(id)
    ? settings.allowedStyleIds.filter((allowed) => allowed !== id)
    : cleanIds([...settings.allowedStyleIds, id]);
  return { ...settings, allowedStyleIds };
}

export interface FormattingVerdict {
  allowed: boolean;
  reason: string;
}

/**
 * May this style be applied? Fail-closed while restrictions are on:
 * an id outside the allow list is refused, including ids the catalogue
 * does not know. AutoFormat may override only when the dialog's
 * override switch is on.
 */
export function canApplyStyle(
  settings: FormattingRestrictions,
  styleId: string,
  source: FormattingSource = 'user',
): FormattingVerdict {
  if (!settings.enabled) return { allowed: true, reason: 'unrestricted' };
  if (source === 'autoformat' && settings.allowAutoFormatOverride)
    return { allowed: true, reason: 'autoformat-override' };
  return settings.allowedStyleIds.includes(styleId)
    ? { allowed: true, reason: 'allowed-style' }
    : { allowed: false, reason: 'style-not-allowed' };
}

/** Direct (non-style) formatting is what the restriction exists to stop. */
export function canApplyDirectFormatting(
  settings: FormattingRestrictions,
  source: FormattingSource = 'user',
): FormattingVerdict {
  if (!settings.enabled) return { allowed: true, reason: 'unrestricted' };
  if (source === 'autoformat' && settings.allowAutoFormatOverride)
    return { allowed: true, reason: 'autoformat-override' };
  return { allowed: false, reason: 'direct-formatting-restricted' };
}

export function canSwitchTheme(settings: FormattingRestrictions): FormattingVerdict {
  return settings.enabled && settings.blockThemeSwitching
    ? { allowed: false, reason: 'theme-switching-blocked' }
    : { allowed: true, reason: settings.enabled ? 'theme-switching-open' : 'unrestricted' };
}

export function canSwitchQuickStyleSet(settings: FormattingRestrictions): FormattingVerdict {
  return settings.enabled && settings.blockQuickStyleSetSwitching
    ? { allowed: false, reason: 'quick-style-set-switching-blocked' }
    : {
        allowed: true,
        reason: settings.enabled ? 'quick-style-set-switching-open' : 'unrestricted',
      };
}

/** Styles the gallery / Styles pane may offer under the restriction. */
export function allowedStyleGallery<T extends StyleRef>(
  settings: FormattingRestrictions,
  catalogue: readonly T[],
): T[] {
  const visible = catalogue.filter((style) => !style.hidden);
  if (!settings.enabled) return visible;
  const allowed = new Set(settings.allowedStyleIds);
  return visible.filter((style) => allowed.has(style.id));
}

/**
 * Enforcing over existing content: Word offers to remove formatting
 * that uses disallowed styles. This names exactly which in-use styles
 * would be stripped and which survive, so the pane can ask first
 * instead of silently reformatting the document.
 */
export function planFormattingEnforcement(
  settings: FormattingRestrictions,
  inUseStyleIds: readonly string[],
): { keepStyleIds: string[]; removeStyleIds: string[]; requiresCleanup: boolean } {
  const inUse = cleanIds([...inUseStyleIds]);
  if (!settings.enabled) return { keepStyleIds: inUse, removeStyleIds: [], requiresCleanup: false };
  const allowed = new Set(settings.allowedStyleIds);
  const keepStyleIds = inUse.filter((id) => allowed.has(id));
  const removeStyleIds = inUse.filter((id) => !allowed.has(id));
  return { keepStyleIds, removeStyleIds, requiresCleanup: removeStyleIds.length > 0 };
}

/**
 * Bridge to the existing protect settings: the pane writes this into
 * `ProtectSettings.allowedStyles`. Disabled restrictions write an empty
 * list so `canEdit` never sees a stale allow list.
 */
export function toProtectAllowedStyles(settings: FormattingRestrictions): string[] {
  return settings.enabled ? [...settings.allowedStyleIds] : [];
}

export function formattingRestrictionsSummary(
  settings: FormattingRestrictions,
  catalogue: readonly StyleRef[] = [],
) {
  const known = new Set(catalogue.map((style) => style.id));
  return {
    enabled: settings.enabled,
    allowedStyleCount: settings.allowedStyleIds.length,
    unknownAllowedStyleCount:
      catalogue.length === 0 ? 0 : settings.allowedStyleIds.filter((id) => !known.has(id)).length,
    blockThemeSwitching: settings.blockThemeSwitching,
    blockQuickStyleSetSwitching: settings.blockQuickStyleSetSwitching,
    allowAutoFormatOverride: settings.allowAutoFormatOverride,
  };
}
