/**
 * Extension icon contributions (VS Code parity, PLAN row 49): parse,
 * validate, register and resolve `contributes.icons` from an extension
 * manifest. Each entry defines a new icon id usable anywhere a theme
 * icon can be used — `$(iconId)` in labels, `new ThemeIcon('iconId')`
 * in the API — with a `description` and a `default`: either the id of
 * an existing theme icon to alias, or a glyph in an icon font shipped
 * with the extension (`fontPath` + `fontCharacter`, e.g. `\E001`).
 * Product icon themes may later redefine the id; loading the font and
 * rendering the glyph remain with the caller. Pure, no I/O.
 *
 * Fail-closed with named issues: a contribution that is not an object,
 * an id that cannot appear in a `$(…)` reference, a missing
 * description, a missing or malformed default, a font path that is
 * absolute, escapes the extension folder, or is not a woff/woff2/ttf
 * font, and a font character that is not a `\XXXX` escape are
 * reported by name and never registered. When two extensions define
 * the same icon id the first registration wins and the later one is
 * reported, mirroring a registry that never silently rebinds an id.
 */

export type IconFontFormat = 'woff' | 'woff2' | 'ttf';

export type IconDefault =
  | { kind: 'alias'; iconId: string }
  | {
      kind: 'font';
      /** Font location as contributed (trimmed), extension-relative. */
      fontPath: string;
      format: IconFontFormat;
      /** Glyph escape as contributed (trimmed), e.g. `\E001`. */
      fontCharacter: string;
      /** Code point named by `fontCharacter`. */
      codePoint: number;
    };

export interface IconContribution {
  extensionId: string;
  id: string;
  description: string;
  default: IconDefault;
}

export type IconIssueCode =
  | 'not-an-object'
  | 'invalid-icon-id'
  | 'invalid-entry'
  | 'missing-description'
  | 'missing-default'
  | 'invalid-default'
  | 'invalid-font-path'
  | 'font-path-escapes-extension'
  | 'invalid-font-format'
  | 'invalid-font-character'
  | 'duplicate-icon-id';

export interface IconIssue {
  code: IconIssueCode;
  message: string;
  extensionId: string;
  /** Icon id of the offending entry, when one was contributed. */
  iconId?: string | undefined;
}

export interface IconParseResult {
  contributions: IconContribution[];
  issues: IconIssue[];
}

export interface IconRegistry {
  contributions: IconContribution[];
  issues: IconIssue[];
  byId: Map<string, IconContribution>;
}

export interface IconFontFace {
  extensionId: string;
  fontPath: string;
  format: IconFontFormat;
  /** Icon ids whose default glyph lives in this font, in registry order. */
  iconIds: string[];
}

export interface IconReference {
  /** The reference as written, e.g. `$(distro-ubuntu~spin)`. */
  raw: string;
  id: string;
  /** Animation modifier after `~` (VS Code defines `spin`), if any. */
  modifier?: string | undefined;
  /** Offset of `raw` within the label it was parsed from. */
  index: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * An icon id must survive being written as `$(id)`: no whitespace,
 * parentheses, `$` or the `~` modifier separator, and no leading or
 * trailing separator punctuation.
 */
export function isValidIconId(id: string): boolean {
  return /^[A-Za-z0-9]+(?:[-_.][A-Za-z0-9]+)*$/.test(id);
}

function classifyFontPath(
  fontPath: string,
): { format: IconFontFormat } | { code: IconIssueCode; message: string } {
  if (/^[a-z][a-z0-9+.-]*:/i.test(fontPath) || fontPath.startsWith('//')) {
    return {
      code: 'invalid-font-path',
      message: `icon fontPath must be extension-relative: ${fontPath}`,
    };
  }
  if (fontPath.startsWith('/') || fontPath.startsWith('\\')) {
    return {
      code: 'font-path-escapes-extension',
      message: `icon fontPath must stay inside the extension folder: ${fontPath}`,
    };
  }
  const segments = fontPath.replaceAll('\\', '/').split('/');
  let depth = 0;
  for (const segment of segments) {
    if (segment === '..') depth -= 1;
    else if (segment !== '' && segment !== '.') depth += 1;
    if (depth < 0) {
      return {
        code: 'font-path-escapes-extension',
        message: `icon fontPath must stay inside the extension folder: ${fontPath}`,
      };
    }
  }
  if (depth === 0) {
    return {
      code: 'invalid-font-path',
      message: `icon fontPath names no file: ${fontPath}`,
    };
  }
  const extension = fontPath.split('.').at(-1)?.toLowerCase();
  if (extension !== 'woff' && extension !== 'woff2' && extension !== 'ttf') {
    return {
      code: 'invalid-font-format',
      message: `icon fontPath must end in .woff, .woff2 or .ttf: ${fontPath}`,
    };
  }
  return { format: extension };
}

function parseDefault(
  raw: unknown,
  id: string,
): { value: IconDefault } | { code: IconIssueCode; message: string } {
  if (raw === undefined) {
    return {
      code: 'missing-default',
      message: `icon ${id} is missing its default`,
    };
  }
  if (typeof raw === 'string') {
    const iconId = raw.trim();
    if (!isValidIconId(iconId)) {
      return {
        code: 'invalid-default',
        message: `icon ${id} default alias is not a valid icon id: ${raw}`,
      };
    }
    if (iconId === id) {
      return {
        code: 'invalid-default',
        message: `icon ${id} cannot alias itself`,
      };
    }
    return { value: { kind: 'alias', iconId } };
  }
  if (!isRecord(raw)) {
    return {
      code: 'invalid-default',
      message: `icon ${id} default must be an icon id or a font glyph`,
    };
  }
  const fontPath = typeof raw.fontPath === 'string' ? raw.fontPath.trim() : '';
  if (fontPath === '') {
    return {
      code: 'invalid-font-path',
      message: `icon ${id} default is missing fontPath`,
    };
  }
  const classified = classifyFontPath(fontPath);
  if ('code' in classified) return classified;
  const fontCharacter = typeof raw.fontCharacter === 'string' ? raw.fontCharacter.trim() : '';
  const glyphEscape = /^\\([0-9a-fA-F]{1,6})$/.exec(fontCharacter);
  const codePoint = glyphEscape?.[1] ? Number.parseInt(glyphEscape[1], 16) : Number.NaN;
  if (!Number.isInteger(codePoint) || codePoint <= 0 || codePoint > 0x10ffff) {
    return {
      code: 'invalid-font-character',
      message: `icon ${id} fontCharacter must be a \\XXXX escape: ${fontCharacter || '(missing)'}`,
    };
  }
  return {
    value: {
      kind: 'font',
      fontPath,
      format: classified.format,
      fontCharacter,
      codePoint,
    },
  };
}

/**
 * Parse one extension's `contributes.icons` value. A missing
 * contribution is empty and issue-free; malformed entries are refused
 * by name while valid siblings still register.
 */
export function parseIconContributions(extensionId: string, raw: unknown): IconParseResult {
  if (raw === undefined) return { contributions: [], issues: [] };
  if (!isRecord(raw)) {
    return {
      contributions: [],
      issues: [
        {
          code: 'not-an-object',
          message: 'contributes.icons must be an object keyed by icon id',
          extensionId,
        },
      ],
    };
  }
  const contributions: IconContribution[] = [];
  const issues: IconIssue[] = [];
  for (const [id, entry] of Object.entries(raw)) {
    if (!isValidIconId(id)) {
      issues.push({
        code: 'invalid-icon-id',
        message: `icon id cannot be used in a $(…) reference: ${id}`,
        extensionId,
        iconId: id,
      });
      continue;
    }
    if (!isRecord(entry)) {
      issues.push({
        code: 'invalid-entry',
        message: `icon ${id} must be an object with description and default`,
        extensionId,
        iconId: id,
      });
      continue;
    }
    const description = typeof entry.description === 'string' ? entry.description.trim() : '';
    if (description === '') {
      issues.push({
        code: 'missing-description',
        message: `icon ${id} is missing its description`,
        extensionId,
        iconId: id,
      });
      continue;
    }
    const parsed = parseDefault(entry.default, id);
    if ('code' in parsed) {
      issues.push({ ...parsed, extensionId, iconId: id });
      continue;
    }
    contributions.push({ extensionId, id, description, default: parsed.value });
  }
  return { contributions, issues };
}

/**
 * Register several extensions' icon contributions in order. The first
 * definition of an icon id wins; a later definition of the same id is
 * reported as a duplicate and never rebinds the id.
 */
export function buildIconRegistry(
  entries: readonly { extensionId: string; icons: unknown }[],
): IconRegistry {
  const contributions: IconContribution[] = [];
  const issues: IconIssue[] = [];
  const byId = new Map<string, IconContribution>();
  for (const entry of entries) {
    const parsed = parseIconContributions(entry.extensionId, entry.icons);
    issues.push(...parsed.issues);
    for (const contribution of parsed.contributions) {
      const existing = byId.get(contribution.id);
      if (existing) {
        issues.push({
          code: 'duplicate-icon-id',
          message: `icon ${contribution.id} from ${contribution.extensionId} duplicates the definition from ${existing.extensionId}`,
          extensionId: contribution.extensionId,
          iconId: contribution.id,
        });
        continue;
      }
      byId.set(contribution.id, contribution);
      contributions.push(contribution);
    }
  }
  return { contributions, issues, byId };
}

/** Distinct icon fonts a registry needs loaded, grouped per extension. */
export function iconFontFaces(registry: IconRegistry): IconFontFace[] {
  const faces = new Map<string, IconFontFace>();
  for (const contribution of registry.contributions) {
    if (contribution.default.kind !== 'font') continue;
    const { fontPath, format } = contribution.default;
    const key = `${contribution.extensionId}\0${fontPath}`;
    const existing = faces.get(key);
    if (existing) existing.iconIds.push(contribution.id);
    else {
      faces.set(key, {
        extensionId: contribution.extensionId,
        fontPath,
        format,
        iconIds: [contribution.id],
      });
    }
  }
  return [...faces.values()];
}

const REFERENCE = /\$\(([A-Za-z0-9]+(?:[-_.][A-Za-z0-9]+)*)(?:~([A-Za-z]+))?\)/g;

/** Every `$(iconId)` / `$(iconId~modifier)` reference in a label. */
export function parseIconReferences(label: string): IconReference[] {
  const references: IconReference[] = [];
  for (const match of label.matchAll(REFERENCE)) {
    const raw = match[0];
    const id = match[1];
    if (!raw || !id) continue;
    // `\$(` is an escaped literal in a label, not a reference.
    if (match.index > 0 && label[match.index - 1] === '\\') continue;
    references.push({
      raw,
      id,
      ...(match[2] ? { modifier: match[2] } : {}),
      index: match.index,
    });
  }
  return references;
}

/**
 * Resolve a label reference (or a bare icon id) against the registry,
 * following alias defaults to the icon they name. Returns the
 * contribution that ultimately provides the glyph, or undefined when
 * the id is unknown, the reference is malformed, or aliases cycle.
 */
export function resolveIconReference(
  registry: IconRegistry,
  reference: string,
): { reference: IconReference; contribution: IconContribution } | undefined {
  const trimmed = reference.trim();
  const parsed = trimmed.startsWith('$(')
    ? parseIconReferences(trimmed)[0]
    : isValidIconId(trimmed)
      ? { raw: trimmed, id: trimmed, index: 0 }
      : undefined;
  if (!parsed || parsed.raw !== trimmed) return undefined;
  const seen = new Set<string>();
  let current = registry.byId.get(parsed.id);
  while (current) {
    if (seen.has(current.id)) return undefined;
    seen.add(current.id);
    if (current.default.kind === 'font') {
      return { reference: parsed, contribution: current };
    }
    current = registry.byId.get(current.default.iconId);
  }
  return undefined;
}

/**
 * Serialize one extension's contributions back to the manifest shape,
 * so a parsed contribution round-trips through `contributes.icons`.
 */
export function serializeIconContributions(
  contributions: readonly IconContribution[],
): Record<string, { description: string; default: unknown }> {
  const icons: Record<string, { description: string; default: unknown }> = {};
  for (const contribution of contributions) {
    icons[contribution.id] = {
      description: contribution.description,
      default:
        contribution.default.kind === 'alias'
          ? contribution.default.iconId
          : {
              fontPath: contribution.default.fontPath,
              fontCharacter: contribution.default.fontCharacter,
            },
    };
  }
  return icons;
}
