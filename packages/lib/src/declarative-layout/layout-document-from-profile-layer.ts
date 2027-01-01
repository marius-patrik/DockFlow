import {
  type BuiltinShellRegionId,
  defaultShellLayout,
  parseShellLayout,
  SHELL_REGION_VISIBILITY_KEYS,
  type ShellRegionId,
  withShellRegionVisibility,
} from '../shell-layout';
import { parseLayoutDocument } from './parse-layout-document';
import { LAYOUT_STRUCTURAL_SETTING_KEYS, type ProfileLayoutLayer } from './profile-layout-layer';
import type { JsonValue, LayoutDocument } from './types';
import { type WholeShellSeeds, wholeShellLayoutDocument } from './whole-shell-layout-document';

const STRUCTURAL = new Set(LAYOUT_STRUCTURAL_SETTING_KEYS);

function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (typeof value === 'object')
    return Object.values(value as Record<string, unknown>).every(isJsonValue);
  return false;
}

/** The layer's non-structural settings, JSON values only. */
function layerSettings(settings: Record<string, unknown>): Record<string, JsonValue> {
  const out: Record<string, JsonValue> = {};
  for (const [key, value] of Object.entries(settings)) {
    if (!STRUCTURAL.has(key) && isJsonValue(value)) out[key] = value;
  }
  return out;
}

function stringSeed(settings: Record<string, unknown>, key: string): string | undefined {
  const value = settings[key];
  return typeof value === 'string' && value ? value : undefined;
}

function numberSeed(settings: Record<string, unknown>, key: string): number | undefined {
  const value = settings[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function booleanSeed(settings: Record<string, unknown>, key: string): boolean | undefined {
  const value = settings[key];
  return typeof value === 'boolean' ? value : undefined;
}

/**
 * Resolve one profile layout layer to its layout document (PLAN 27).
 * An explicit tree wins — `root` on the layer, else the tree stored
 * in `settings['general.declarativeLayout']` — and is parsed
 * fail-closed. A layer with no tree (every builtin profile today)
 * derives the whole-shell tree from its v8 region lists and
 * placement settings, so each profile's look is an explicit tree
 * with no code branch per profile. Non-structural settings ride in
 * `document.settings`; structural keys are consumed into the tree
 * (placement seeds stay recorded there, losslessly, as the
 * whole-shell builder already does). Pure.
 */
export function layoutDocumentFromProfileLayer(layer: ProfileLayoutLayer): LayoutDocument {
  const settings = layer.settings ?? {};
  const own = layerSettings(settings);
  const label = layer.label;

  if (layer.root !== undefined) {
    return parseLayoutDocument({
      kind: 'layout',
      version: 1,
      label,
      root: layer.root,
      settings: own,
      detached: layer.detached,
    });
  }

  const stored = settings['general.declarativeLayout'];
  if (stored !== undefined && stored !== null) {
    const document = parseLayoutDocument(stored);
    return {
      ...document,
      label: label ?? document.label,
      settings: { ...document.settings, ...own },
    };
  }

  const visibility: Partial<Record<ShellRegionId, boolean>> = {};
  for (const region of Object.keys(SHELL_REGION_VISIBILITY_KEYS) as BuiltinShellRegionId[]) {
    const key = SHELL_REGION_VISIBILITY_KEYS[region];
    const choice = key ? booleanSeed(settings, key) : undefined;
    if (choice !== undefined) visibility[region] = choice;
  }
  const shell = withShellRegionVisibility(
    parseShellLayout(settings['general.shellLayout']) ??
      defaultShellLayout({
        omnibarLocation: stringSeed(settings, 'general.omnibarLocation'),
        languageMenuLocation: stringSeed(settings, 'general.languageMenuLocation'),
        settingsButtonLocation: stringSeed(settings, 'general.settingsButtonLocation'),
        secondaryPanelToggleLocation: stringSeed(settings, 'general.secondaryPanelToggleLocation'),
        secondarySidebarToggleLocation: stringSeed(
          settings,
          'general.secondarySidebarToggleLocation',
        ),
      }),
    visibility,
  );
  const seeds: WholeShellSeeds = {
    sidebarPosition: stringSeed(settings, 'appearance.sidebarPosition'),
    sidebarWidth: numberSeed(settings, 'appearance.sidebarWidth'),
    sidebarVisible: booleanSeed(settings, 'appearance.sidebarVisible'),
    titlebarPlacement: stringSeed(settings, 'appearance.titlebarPlacement'),
    statusbarPlacement: stringSeed(settings, 'appearance.statusbarPlacement'),
    secondarySidebarEnabled: booleanSeed(settings, 'general.secondarySidebarEnabled'),
    secondarySidebarSide: stringSeed(settings, 'general.secondarySidebarSide'),
    secondarySidebarWidth: numberSeed(settings, 'general.secondarySidebarWidth'),
    secondaryPanelEnabled: booleanSeed(settings, 'general.secondaryPanelEnabled'),
    secondaryPanelLocation: stringSeed(settings, 'general.secondaryPanelLocation'),
    pinnedPlacement: stringSeed(settings, 'general.pinnedPlacement'),
    activityBarSide: stringSeed(settings, 'general.activityBarSide'),
    pinnedDockPosition: stringSeed(settings, 'general.pinnedDockPosition'),
    omnibarLocation: stringSeed(settings, 'general.omnibarLocation'),
    tabBarPosition: stringSeed(settings, 'appearance.tabBarPosition'),
  };
  const document = wholeShellLayoutDocument(shell, seeds);
  return {
    ...document,
    label,
    settings: { ...document.settings, ...own },
  };
}
