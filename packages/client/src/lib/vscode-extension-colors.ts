/**
 * VS Code extension colour contributions (parity §14, PLAN row 46):
 * the pure engine behind `contributes.colors` — an extension declares
 * themeable colour ids with a description and a default per theme
 * kind (`dark`, `light`, `highContrast`, `highContrastLight`), themes
 * and `workbench.colorCustomizations` override them, and code reads
 * the resolved value back (the `ThemeColor` id contract).
 *
 * Pure and shared client/server. There is no extension host yet:
 * nothing here runs extension code or paints — it decides, from the
 * manifests extensions would ship, which colour ids are valid, who
 * owns each id, and what value wins for a given theme kind and user
 * customisations, so host, CLI and MCP agree before any code runs.
 * The shipped theme stack and settings import are separate surfaces;
 * this module only models the extension contribution contract.
 *
 * Fail-closed with named issues: a colour with a malformed id,
 * missing description or no valid default is dropped by name; a
 * malformed per-kind default is named and that kind dropped, never
 * silently coerced. Colour ids are case-sensitive dotted identifiers
 * (VS Code treats `myExt.color` and `myext.color` as different ids);
 * extension ids are case-insensitive (`publisher.name`) and
 * normalise to lowercase. The first extension to contribute an id
 * owns it — a later duplicate is refused by name, matching VS Code,
 * which keeps the first registration.
 */
import { omitUndefined } from './omit-undefined';

import { omitUndefined } from './omit-undefined';

export const MAX_COLOR_EXTENSIONS = 1_000;
export const MAX_COLORS_PER_EXTENSION = 1_000;
export const MAX_COLOR_ID_CHARS = 200;
export const MAX_COLOR_DESCRIPTION_CHARS = 1_000;
export const MAX_COLOR_CUSTOMIZATIONS = 10_000;

/** VS Code theme kinds a colour default can be declared for. */
export type ExtensionColorThemeKind = 'dark' | 'light' | 'highContrast' | 'highContrastLight';

export const EXTENSION_COLOR_THEME_KINDS: ExtensionColorThemeKind[] = [
  'dark',
  'light',
  'highContrast',
  'highContrastLight',
];

/**
 * Fallback chain per kind: high-contrast kinds fall back to their
 * base kind, base kinds fall back to each other, so a colour that
 * declares only a `dark` default still resolves under a light theme
 * (VS Code requires both, but resolution must never return a hole).
 */
export const COLOR_KIND_FALLBACK: Record<ExtensionColorThemeKind, ExtensionColorThemeKind[]> = {
  dark: ['dark', 'light'],
  light: ['light', 'dark'],
  highContrast: ['highContrast', 'dark', 'light'],
  highContrastLight: ['highContrastLight', 'light', 'dark'],
};

export interface ExtensionColor {
  /** Dotted colour id, e.g. `myExtension.errorForeground`. */
  id: string;
  description: string;
  /** Normalised `#rrggbb` / `#rrggbbaa` defaults by theme kind. */
  defaults: Partial<Record<ExtensionColorThemeKind, string>>;
  /** Owning extension id, lowercased `publisher.name`. */
  extensionId: string;
}

export interface ExtensionColorIssue {
  code:
    | 'invalid-extension-id'
    | 'invalid-color-id'
    | 'missing-description'
    | 'no-valid-default'
    | 'invalid-default'
    | 'duplicate-color-id'
    | 'unknown-customization'
    | 'invalid-customization'
    | 'too-many';
  message: string;
  extensionId?: string;
  colorId?: string;
}

export interface ExtensionColorRegistry {
  colors: ExtensionColor[];
  issues: ExtensionColorIssue[];
}

const EXTENSION_ID_RE = /^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/i;
/** Dotted segments of word chars; at least one dot (namespaced). */
const COLOR_ID_RE = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)+$/;
const HEX_RE = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_RE =
  /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d+)\s*)?\)$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalise a colour literal to lowercase `#rrggbb`, or `#rrggbbaa`
 * when alpha is present and not fully opaque. Accepts `#rgb`,
 * `#rgba`, `#rrggbb`, `#rrggbbaa` and `rgb()`/`rgba()` (the forms
 * VS Code accepts in `contributes.colors` defaults and in
 * `workbench.colorCustomizations`). Returns null for anything else —
 * named colours and `hsl()` are not part of the contract.
 */
export function normalizeExtensionColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (HEX_RE.test(text)) {
    const hex = text.slice(1).toLowerCase();
    const expanded = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
    if (expanded.length === 8 && expanded.endsWith('ff')) {
      return `#${expanded.slice(0, 6)}`;
    }
    return `#${expanded}`;
  }
  const rgb = RGB_RE.exec(text);
  if (rgb) {
    const channels = [rgb[1], rgb[2], rgb[3]].map((part) => Number.parseInt(part as string, 10));
    if (channels.some((channel) => channel > 255)) return null;
    const hex = channels.map((channel) => channel.toString(16).padStart(2, '0')).join('');
    if (rgb[4] === undefined) return `#${hex}`;
    const alpha = Math.round(Number.parseFloat(rgb[4]) * 255);
    if (alpha >= 255) return `#${hex}`;
    return `#${hex}${alpha.toString(16).padStart(2, '0')}`;
  }
  return null;
}

/** Alpha channel 0..1 of a normalised colour (1 when opaque). */
export function extensionColorAlpha(color: string): number {
  const normalized = normalizeExtensionColor(color);
  if (normalized?.length !== 9) return 1;
  return Number.parseInt(normalized.slice(7, 9), 16) / 255;
}

function parseColorDefaults(
  owner: string,
  id: string,
  rawDefaults: unknown,
  issues: ExtensionColorIssue[],
): Partial<Record<ExtensionColorThemeKind, string>> {
  const raw = isRecord(rawDefaults) ? rawDefaults : {};
  const defaults: Partial<Record<ExtensionColorThemeKind, string>> = {};
  for (const kind of EXTENSION_COLOR_THEME_KINDS) {
    if (raw[kind] === undefined) continue;
    const normalized = normalizeExtensionColor(raw[kind]);
    if (!normalized) {
      issues.push({
        code: 'invalid-default',
        message: `${owner}: colour ${id} has invalid ${kind} default ${String(raw[kind])}`,
        extensionId: owner,
        colorId: id,
      });
      continue;
    }
    defaults[kind] = normalized;
  }
  return defaults;
}

/**
 * Parse one extension's `contributes.colors` array. Entries are
 * `{ id, description, defaults: { dark, light, highContrast,
 * highContrastLight } }`; `dark` and `light` defaults are required
 * by VS Code, so a missing one is a named issue but the colour is
 * kept while at least one kind is valid (resolution falls back).
 */
export function parseExtensionColors(
  extensionId: unknown,
  contributes: unknown,
): ExtensionColorRegistry {
  const issues: ExtensionColorIssue[] = [];
  if (typeof extensionId !== 'string' || !EXTENSION_ID_RE.test(extensionId)) {
    return {
      colors: [],
      issues: [
        {
          code: 'invalid-extension-id',
          message: `invalid extension id: ${String(extensionId)}`,
        },
      ],
    };
  }
  const owner = extensionId.toLowerCase();
  if (!Array.isArray(contributes)) return { colors: [], issues };
  if (contributes.length > MAX_COLORS_PER_EXTENSION) {
    issues.push({
      code: 'too-many',
      message: `${owner} contributes ${contributes.length} colours, capped at ${MAX_COLORS_PER_EXTENSION}`,
      extensionId: owner,
    });
  }
  const colors: ExtensionColor[] = [];
  const seen = new Set<string>();
  for (const entry of contributes.slice(0, MAX_COLORS_PER_EXTENSION)) {
    if (!isRecord(entry)) {
      issues.push({
        code: 'invalid-color-id',
        message: `${owner}: colour entry is not an object`,
        extensionId: owner,
      });
      continue;
    }
    const id = entry.id;
    if (typeof id !== 'string' || id.length > MAX_COLOR_ID_CHARS || !COLOR_ID_RE.test(id)) {
      issues.push({
        code: 'invalid-color-id',
        message: `${owner}: invalid colour id ${String(id)}`,
        extensionId: owner,
      });
      continue;
    }
    if (seen.has(id)) {
      issues.push({
        code: 'duplicate-color-id',
        message: `${owner}: duplicate colour id ${id}`,
        extensionId: owner,
        colorId: id,
      });
      continue;
    }
    const description = typeof entry.description === 'string' ? entry.description.trim() : '';
    if (!description) {
      issues.push({
        code: 'missing-description',
        message: `${owner}: colour ${id} has no description`,
        extensionId: owner,
        colorId: id,
      });
      continue;
    }
    const defaults = parseColorDefaults(owner, id, entry.defaults, issues);
    if (Object.keys(defaults).length === 0) {
      issues.push({
        code: 'no-valid-default',
        message: `${owner}: colour ${id} has no valid default`,
        extensionId: owner,
        colorId: id,
      });
      continue;
    }
    for (const required of ['dark', 'light'] as const) {
      if (!defaults[required]) {
        issues.push({
          code: 'invalid-default',
          message: `${owner}: colour ${id} is missing the required ${required} default`,
          extensionId: owner,
          colorId: id,
        });
      }
    }
    seen.add(id);
    colors.push({
      id,
      description: description.slice(0, MAX_COLOR_DESCRIPTION_CHARS),
      defaults,
      extensionId: owner,
    });
  }
  return { colors, issues };
}

/**
 * Merge every extension's contributions into one registry. Input
 * order is registration order: the first extension to contribute an
 * id owns it, later duplicates are refused by name. Colours come
 * back sorted by id for stable display; issues keep input order.
 */
export function buildExtensionColorRegistry(
  extensions: { extensionId: unknown; colors?: unknown }[],
): ExtensionColorRegistry {
  const issues: ExtensionColorIssue[] = [];
  const byId = new Map<string, ExtensionColor>();
  const list = Array.isArray(extensions) ? extensions : [];
  if (list.length > MAX_COLOR_EXTENSIONS) {
    issues.push({
      code: 'too-many',
      message: `${list.length} extensions, capped at ${MAX_COLOR_EXTENSIONS}`,
    });
  }
  for (const extension of list.slice(0, MAX_COLOR_EXTENSIONS)) {
    if (!isRecord(extension)) continue;
    const parsed = parseExtensionColors(extension.extensionId, extension.colors);
    issues.push(...parsed.issues);
    for (const color of parsed.colors) {
      const existing = byId.get(color.id);
      if (existing) {
        issues.push({
          code: 'duplicate-color-id',
          message: `${color.id} already contributed by ${existing.extensionId}, ignoring ${color.extensionId}`,
          extensionId: color.extensionId,
          colorId: color.id,
        });
        continue;
      }
      byId.set(color.id, color);
    }
  }
  return {
    colors: [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)),
    issues,
  };
}

/** Default value of one colour for a theme kind, with fallback. */
export function resolveExtensionColorDefault(
  color: ExtensionColor,
  kind: ExtensionColorThemeKind,
): string | null {
  for (const candidate of COLOR_KIND_FALLBACK[kind]) {
    const value = color.defaults[candidate];
    if (value) return value;
  }
  return null;
}

export interface ResolvedExtensionColor {
  id: string;
  extensionId: string;
  /** Effective value after defaults and customisations. */
  value: string;
  source: 'default' | 'customization' | 'theme-customization';
}

export interface ExtensionColorResolution {
  colors: ResolvedExtensionColor[];
  issues: ExtensionColorIssue[];
}

/**
 * Resolve the registry for one theme kind plus the user's
 * `workbench.colorCustomizations`: flat `"<colorId>": "<value>"`
 * entries apply to every theme, `"[<Theme Name>]": { ... }` blocks
 * apply only when `themeName` matches and win over flat entries.
 * Customising an id nobody contributed is named and ignored (VS Code
 * also accepts built-in workbench ids there — those are not this
 * registry's to resolve, so they are reported, not applied).
 */
export function resolveExtensionColors(
  registry: ExtensionColorRegistry,
  options: {
    kind: ExtensionColorThemeKind;
    themeName?: string | undefined;
    customizations?: unknown;
  },
): ExtensionColorResolution {
  const issues: ExtensionColorIssue[] = [];
  const known = new Set(registry.colors.map((color) => color.id));
  const flat = new Map<string, string>();
  const themed = new Map<string, string>();

  const collect = (entries: Record<string, unknown>, into: Map<string, string>) => {
    const keys = Object.keys(entries);
    if (keys.length > MAX_COLOR_CUSTOMIZATIONS) {
      issues.push({
        code: 'too-many',
        message: `${keys.length} colour customisations, capped at ${MAX_COLOR_CUSTOMIZATIONS}`,
      });
    }
    for (const key of keys.slice(0, MAX_COLOR_CUSTOMIZATIONS)) {
      if (key.startsWith('[')) continue;
      if (!known.has(key)) {
        issues.push({
          code: 'unknown-customization',
          message: `customisation for unknown colour id ${key}`,
          colorId: key,
        });
        continue;
      }
      const normalized = normalizeExtensionColor(entries[key]);
      if (!normalized) {
        issues.push({
          code: 'invalid-customization',
          message: `invalid customisation value for ${key}: ${String(entries[key])}`,
          colorId: key,
        });
        continue;
      }
      into.set(key, normalized);
    }
  };

  if (isRecord(options.customizations)) {
    collect(options.customizations, flat);
    if (options.themeName) {
      const block = options.customizations[`[${options.themeName}]`];
      if (isRecord(block)) collect(block, themed);
    }
  }

  const colors: ResolvedExtensionColor[] = [];
  for (const color of registry.colors) {
    const themeValue = themed.get(color.id);
    const flatValue = flat.get(color.id);
    const fallback = resolveExtensionColorDefault(color, options.kind);
    const value = themeValue ?? flatValue ?? fallback;
    if (!value) continue;
    colors.push({
      id: color.id,
      extensionId: color.extensionId,
      value,
      source: themeValue ? 'theme-customization' : flatValue ? 'customization' : 'default',
    });
  }
  return { colors, issues };
}

/** One-shot plan: build the registry and resolve it for a theme. */
export function planExtensionColors(input: {
  extensions?: { extensionId: unknown; colors?: unknown }[] | undefined;
  kind?: ExtensionColorThemeKind | undefined;
  themeName?: string | undefined;
  customizations?: unknown;
}): ExtensionColorResolution & { registry: ExtensionColorRegistry } {
  const registry = buildExtensionColorRegistry(input.extensions ?? []);
  const kind = EXTENSION_COLOR_THEME_KINDS.includes(input.kind as ExtensionColorThemeKind)
    ? (input.kind as ExtensionColorThemeKind)
    : 'dark';
  const resolved = resolveExtensionColors(
    registry,
    omitUndefined({ kind, themeName: input.themeName, customizations: input.customizations }),
  );
  return {
    registry,
    colors: resolved.colors,
    issues: [...registry.issues, ...resolved.issues],
  };
}
