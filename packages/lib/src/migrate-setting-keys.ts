import { SETTING_KEY_ALIASES } from './setting-key-aliases';
import { resolveSettingsNavWidthRem, SETTINGS_NAV_WIDTH_VAR } from './settings-intent-group';

/** Final current key for an alias, following rename chains (a -> b -> c).
 *  A cycle stops at the first repeat so values are preserved, not lost. */
function resolveCurrentKey(
  alias: string,
  aliases: Readonly<Record<string, string>>,
): { current: string; chainLength: number } {
  let current = aliases[alias] as string;
  let chainLength = 1;
  const seen = new Set([alias]);
  while (Object.hasOwn(aliases, current) && !seen.has(current)) {
    seen.add(current);
    current = aliases[current] as string;
    chainLength += 1;
  }
  return { current, chainLength };
}

/**
 * Normalise renamed setting keys in a values record: an alias fills
 * its current key only when the current key has no value (an explicit
 * current value always wins), and the alias itself is dropped so
 * storage self-heals on the next save. Returns the input unchanged
 * (same reference) when no alias is present.
 *
 * Data-loss guards:
 * - `undefined` never counts as a value. An explicit `undefined`
 *   current key (a spread/merge artefact) must not shadow the alias
 *   value that is then dropped, and an `undefined` alias must not
 *   shadow the default downstream.
 * - Rename chains resolve to the final key, so a second rename of an
 *   already-renamed key cannot strand a value under a retired name
 *   that a managed-key filter would drop. When several aliases in one
 *   chain are present, the most current name wins.
 */
export function migrateSettingKeys(
  values: Record<string, unknown>,
  aliases: Readonly<Record<string, string>> = SETTING_KEY_ALIASES,
): Record<string, unknown> {
  const present = Object.keys(aliases).filter((alias) => Object.hasOwn(values, alias));
  // editor.wordWrap was a boolean before it became the VS Code select
  // (off/on/wordWrapColumn/bounded); stored booleans normalise so the
  // Settings form, validation and Monaco all see the current shape.
  const legacyWordWrap = typeof values['editor.wordWrap'] === 'boolean';
  // Removed duplicates: window.autoDetectColorScheme was Theme=System;
  // workbench.productIconTheme animated/static overrode the UI icon pack.
  const legacyAutoDetect = Object.hasOwn(values, 'window.autoDetectColorScheme');
  const legacyProductIcon = Object.hasOwn(values, 'workbench.productIconTheme');
  // Removed duplicate: general.settingsNavWidth (px) is the
  // --settings-nav-width theme variable now (#1764).
  const legacyNavWidth = Object.hasOwn(values, 'general.settingsNavWidth');
  if (
    present.length === 0 &&
    !legacyWordWrap &&
    !legacyAutoDetect &&
    !legacyProductIcon &&
    !legacyNavWidth
  ) {
    return values;
  }
  const migrated: Record<string, unknown> = { ...values };
  if (legacyWordWrap) {
    migrated['editor.wordWrap'] = values['editor.wordWrap'] ? 'on' : 'off';
  }
  if (legacyAutoDetect) {
    if (values['window.autoDetectColorScheme'] === true) {
      migrated['appearance.theme'] = 'system';
    }
    delete migrated['window.autoDetectColorScheme'];
  }
  if (legacyProductIcon) {
    const product = values['workbench.productIconTheme'];
    if (product === 'animated' || product === 'static' || product === 'codicons') {
      migrated['appearance.uiIconPack'] = product;
    }
    delete migrated['workbench.productIconTheme'];
  }
  if (legacyNavWidth) {
    // A stored width other than the old 176px default was chosen by
    // drag/slider, so it carries over as a theme override (px at the
    // default 14px root); the old default itself falls through to
    // the narrower registry default. An explicit theme override
    // already present wins per mode.
    const px = values['general.settingsNavWidth'];
    if (typeof px === 'number' && Number.isFinite(px) && px !== 176) {
      const rem = `${resolveSettingsNavWidthRem(px / 14)}rem`;
      const themeVars =
        typeof migrated['appearance.themeVars'] === 'object' &&
        migrated['appearance.themeVars'] !== null
          ? (migrated['appearance.themeVars'] as Record<string, unknown>)
          : {};
      const mode = (value: unknown): Record<string, unknown> => {
        const next =
          typeof value === 'object' && value !== null
            ? { ...(value as Record<string, unknown>) }
            : {};
        if (!(SETTINGS_NAV_WIDTH_VAR in next)) next[SETTINGS_NAV_WIDTH_VAR] = rem;
        return next;
      };
      migrated['appearance.themeVars'] = {
        ...themeVars,
        dark: mode(themeVars.dark),
        light: mode(themeVars.light),
      };
    }
    delete migrated['general.settingsNavWidth'];
  }
  const fills = present
    .map((alias) => ({ alias, value: values[alias], ...resolveCurrentKey(alias, aliases) }))
    .sort((a, b) => a.chainLength - b.chainLength);
  for (const { alias } of fills) delete migrated[alias];
  for (const { current, value } of fills) {
    if (value === undefined) continue;
    if (current === '__proto__' || current === 'constructor' || current === 'prototype') {
      continue;
    }
    if (migrated[current] === undefined) migrated[current] = value;
  }
  return migrated;
}
