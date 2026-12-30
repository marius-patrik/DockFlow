/**
 * VS Code extension settings UI integration + badges/notifications,
 * contract half (parity §14, PLAN row 49): the pure rules behind an
 * extension's contributed `configuration` — parsing contribution
 * sections/properties, validating values against the declared schema,
 * scope-aware layer resolution (default < user < remote < workspace <
 * folder < language), the settings-editor row model (control kind,
 * modified state, `@ext:`/`@modified`/text search), and the badge /
 * notification planning an extension surface renders. Pure, shared
 * client/server; rendering the settings editor and toasts remains.
 *
 * Fail-closed with named issues: a malformed property, a default that
 * violates its own schema, a value written at a layer its scope
 * forbids, or an invalid badge/notification is reported by name and
 * excluded, never silently accepted, coerced, or dropped.
 */

export type ExtensionSettingScope =
  | 'application'
  | 'machine'
  | 'machine-overridable'
  | 'window'
  | 'resource'
  | 'language-overridable';

export type ExtensionSettingLayer = 'user' | 'remote' | 'workspace' | 'folder' | 'language';

export type ExtensionSettingType =
  'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | 'null';

export type ExtensionSettingControl =
  'checkbox' | 'dropdown' | 'number' | 'text' | 'list' | 'object-edit-json';

export interface ExtensionSettingsIssue {
  code:
    | 'invalid-extension-id'
    | 'invalid-configuration'
    | 'invalid-section'
    | 'invalid-property-key'
    | 'duplicate-property'
    | 'invalid-type'
    | 'invalid-scope'
    | 'invalid-enum'
    | 'enum-description-mismatch'
    | 'default-not-in-enum'
    | 'default-type-mismatch'
    | 'invalid-pattern'
    | 'invalid-range'
    | 'value-type-mismatch'
    | 'value-not-in-enum'
    | 'value-out-of-range'
    | 'value-pattern-mismatch'
    | 'value-length'
    | 'unknown-setting-key'
    | 'scope-forbids-layer'
    | 'invalid-badge-count'
    | 'invalid-notification'
    | 'progress-out-of-range';
  message: string;
  detail?: string | undefined;
}

export interface ExtensionSettingProperty {
  key: string;
  types: ExtensionSettingType[];
  defaultValue: unknown;
  hasDefault: boolean;
  description?: string | undefined;
  markdownDescription?: string | undefined;
  enumValues?: unknown[] | undefined;
  enumDescriptions?: string[] | undefined;
  scope: ExtensionSettingScope;
  order: number;
  tags: string[];
  deprecationMessage?: string | undefined;
  minimum?: number | undefined;
  maximum?: number | undefined;
  minLength?: number | undefined;
  maxLength?: number | undefined;
  pattern?: string | undefined;
  itemsType?: ExtensionSettingType | undefined;
  control: ExtensionSettingControl;
}

export interface ExtensionSettingSection {
  extensionId: string;
  title: string;
  order: number;
  properties: ExtensionSettingProperty[];
}

/** `publisher.name`, the id every extension contribution is keyed by. */
const EXTENSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*\.[A-Za-z0-9][A-Za-z0-9_-]*$/;
/** Setting keys are dotted identifiers (`editor.fontSize`). */
const SETTING_KEY = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/;
const SCOPES: ExtensionSettingScope[] = [
  'application',
  'machine',
  'machine-overridable',
  'window',
  'resource',
  'language-overridable',
];
const TYPES: ExtensionSettingType[] = [
  'string',
  'number',
  'integer',
  'boolean',
  'array',
  'object',
  'null',
];
/** Layers a scope may be written at, lowest precedence first. */
const SCOPE_LAYERS: Record<ExtensionSettingScope, ExtensionSettingLayer[]> = {
  application: ['user'],
  machine: ['user', 'remote'],
  'machine-overridable': ['user', 'remote', 'workspace', 'folder'],
  window: ['user', 'remote', 'workspace'],
  resource: ['user', 'remote', 'workspace', 'folder'],
  'language-overridable': ['user', 'remote', 'workspace', 'folder', 'language'],
};
export const EXTENSION_SETTING_LAYERS: ExtensionSettingLayer[] = [
  'user',
  'remote',
  'workspace',
  'folder',
  'language',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function typeOf(value: unknown): ExtensionSettingType | 'undefined' {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'object') {
    return typeof value as ExtensionSettingType;
  }
  return 'undefined';
}

function matchesType(types: ExtensionSettingType[], value: unknown): boolean {
  const actual = typeOf(value);
  if (actual === 'undefined') return false;
  // An integer satisfies a `number` declaration, as in JSON Schema.
  return types.includes(actual) || (actual === 'integer' && types.includes('number'));
}

function controlFor(types: ExtensionSettingType[], hasEnum: boolean): ExtensionSettingControl {
  if (hasEnum) return 'dropdown';
  if (types.length === 1) {
    if (types[0] === 'boolean') return 'checkbox';
    if (types[0] === 'number' || types[0] === 'integer') return 'number';
    if (types[0] === 'string') return 'text';
    if (types[0] === 'array') return 'list';
  }
  return 'object-edit-json';
}

function parseEnum(
  key: string,
  raw: Record<string, unknown>,
  issues: ExtensionSettingsIssue[],
): { ok: boolean; enumValues?: unknown[] | undefined; enumDescriptions?: string[] | undefined } {
  if (raw.enum === undefined) return { ok: true };
  if (!Array.isArray(raw.enum) || raw.enum.length === 0) {
    issues.push({
      code: 'invalid-enum',
      message: `Setting ${key} enum must be a non-empty array`,
      detail: key,
    });
    return { ok: false };
  }
  const enumValues = raw.enum;
  if (raw.enumDescriptions === undefined) return { ok: true, enumValues };
  if (
    !Array.isArray(raw.enumDescriptions) ||
    raw.enumDescriptions.length !== enumValues.length ||
    raw.enumDescriptions.some((d) => typeof d !== 'string')
  ) {
    issues.push({
      code: 'enum-description-mismatch',
      message: `Setting ${key} enumDescriptions must match the enum length`,
      detail: key,
    });
    return { ok: false };
  }
  return { ok: true, enumValues, enumDescriptions: raw.enumDescriptions as string[] };
}

function parseBounds(key: string, raw: Record<string, unknown>, issues: ExtensionSettingsIssue[]) {
  const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
  const bounds = {
    minimum: num(raw.minimum),
    maximum: num(raw.maximum),
    minLength: num(raw.minLength),
    maxLength: num(raw.maxLength),
  };
  const empty =
    (bounds.minimum !== undefined &&
      bounds.maximum !== undefined &&
      bounds.minimum > bounds.maximum) ||
    (bounds.minLength !== undefined &&
      bounds.maxLength !== undefined &&
      bounds.minLength > bounds.maxLength);
  if (empty) {
    issues.push({
      code: 'invalid-range',
      message: `Setting ${key} declares an empty range`,
      detail: key,
    });
    return null;
  }
  return bounds;
}

function parseProperty(
  key: string,
  raw: unknown,
  issues: ExtensionSettingsIssue[],
): ExtensionSettingProperty | null {
  if (!SETTING_KEY.test(key)) {
    issues.push({
      code: 'invalid-property-key',
      message: `Setting key must be a dotted identifier, got: ${key || '(empty)'}`,
      detail: key,
    });
    return null;
  }
  if (!isRecord(raw)) {
    issues.push({
      code: 'invalid-configuration',
      message: `Setting ${key} must be a schema object`,
      detail: key,
    });
    return null;
  }
  const rawTypes = Array.isArray(raw.type) ? raw.type : [raw.type];
  const types = rawTypes.filter((t): t is ExtensionSettingType =>
    TYPES.includes(t as ExtensionSettingType),
  );
  if (types.length === 0 || types.length !== rawTypes.length) {
    issues.push({
      code: 'invalid-type',
      message: `Setting ${key} declares an unknown type: ${JSON.stringify(raw.type)}`,
      detail: key,
    });
    return null;
  }
  const scope = (raw.scope ?? 'window') as ExtensionSettingScope;
  if (!SCOPES.includes(scope)) {
    issues.push({
      code: 'invalid-scope',
      message: `Setting ${key} declares an unknown scope: ${String(raw.scope)}`,
      detail: key,
    });
    return null;
  }
  const parsedEnum = parseEnum(key, raw, issues);
  if (!parsedEnum.ok) return null;
  const { enumValues, enumDescriptions } = parsedEnum;
  const bounds = parseBounds(key, raw, issues);
  if (!bounds) return null;
  const { minimum, maximum, minLength, maxLength } = bounds;
  const pattern = typeof raw.pattern === 'string' ? raw.pattern : undefined;
  if (pattern !== undefined) {
    try {
      new RegExp(pattern);
    } catch {
      issues.push({
        code: 'invalid-pattern',
        message: `Setting ${key} pattern does not compile: ${pattern}`,
        detail: key,
      });
      return null;
    }
  }
  const itemsType =
    isRecord(raw.items) && TYPES.includes(raw.items.type as ExtensionSettingType)
      ? (raw.items.type as ExtensionSettingType)
      : undefined;
  const property: ExtensionSettingProperty = {
    key,
    types,
    defaultValue: raw.default,
    hasDefault: 'default' in raw,
    description: typeof raw.description === 'string' ? raw.description : undefined,
    markdownDescription:
      typeof raw.markdownDescription === 'string' ? raw.markdownDescription : undefined,
    enumValues,
    enumDescriptions,
    scope,
    order: typeof raw.order === 'number' ? raw.order : 0,
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : [],
    deprecationMessage:
      typeof raw.deprecationMessage === 'string' ? raw.deprecationMessage : undefined,
    minimum,
    maximum,
    minLength,
    maxLength,
    pattern,
    itemsType,
    control: controlFor(types, enumValues !== undefined),
  };
  if (property.hasDefault) {
    if (enumValues && !enumValues.some((v) => Object.is(v, property.defaultValue))) {
      issues.push({
        code: 'default-not-in-enum',
        message: `Setting ${key} default is not one of its enum values`,
        detail: key,
      });
      return null;
    }
    if (!matchesType(types, property.defaultValue)) {
      issues.push({
        code: 'default-type-mismatch',
        message: `Setting ${key} default does not match its declared type`,
        detail: key,
      });
      return null;
    }
  }
  return property;
}

/**
 * Parse one extension's `contributes.configuration` (a section object
 * or an array of them) into ordered sections of validated properties.
 * Duplicate keys across sections keep the first declaration and name
 * the rest.
 */
export function parseExtensionConfiguration(
  extensionId: string,
  configuration: unknown,
): { sections: ExtensionSettingSection[]; issues: ExtensionSettingsIssue[] } {
  const issues: ExtensionSettingsIssue[] = [];
  if (!EXTENSION_ID.test(extensionId)) {
    issues.push({
      code: 'invalid-extension-id',
      message: `Extension id must be publisher.name, got: ${extensionId || '(empty)'}`,
      detail: extensionId,
    });
    return { sections: [], issues };
  }
  const rawSections = Array.isArray(configuration) ? configuration : [configuration];
  const sections: ExtensionSettingSection[] = [];
  const seen = new Set<string>();
  for (const rawSection of rawSections) {
    if (!isRecord(rawSection) || !isRecord(rawSection.properties)) {
      issues.push({
        code: 'invalid-section',
        message: `Extension ${extensionId} configuration section needs a properties object`,
        detail: extensionId,
      });
      continue;
    }
    const properties: ExtensionSettingProperty[] = [];
    for (const [key, rawProperty] of Object.entries(rawSection.properties)) {
      if (seen.has(key)) {
        issues.push({
          code: 'duplicate-property',
          message: `Setting ${key} is declared more than once by ${extensionId}`,
          detail: key,
        });
        continue;
      }
      const property = parseProperty(key, rawProperty, issues);
      if (property) {
        seen.add(key);
        properties.push(property);
      }
    }
    properties.sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
    sections.push({
      extensionId,
      title: typeof rawSection.title === 'string' ? rawSection.title : extensionId,
      order: typeof rawSection.order === 'number' ? rawSection.order : 0,
      properties,
    });
  }
  sections.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return { sections, issues };
}

/** Validate one candidate value against a parsed property schema. */
export function validateExtensionSettingValue(
  property: ExtensionSettingProperty,
  value: unknown,
): ExtensionSettingsIssue[] {
  const issues: ExtensionSettingsIssue[] = [];
  const fail = (code: ExtensionSettingsIssue['code'], message: string) =>
    issues.push({ code, message, detail: property.key });
  if (!matchesType(property.types, value)) {
    fail(
      'value-type-mismatch',
      `Setting ${property.key} expects ${property.types.join(' | ')}, got ${typeOf(value)}`,
    );
    return issues;
  }
  if (
    property.enumValues &&
    !property.enumValues.some((v) => JSON.stringify(v) === JSON.stringify(value))
  ) {
    fail('value-not-in-enum', `Setting ${property.key} value is not one of its enum values`);
  }
  if (typeof value === 'number') {
    if (
      (property.minimum !== undefined && value < property.minimum) ||
      (property.maximum !== undefined && value > property.maximum)
    ) {
      fail('value-out-of-range', `Setting ${property.key} value ${value} is out of range`);
    }
  }
  if (typeof value === 'string') {
    if (
      (property.minLength !== undefined && value.length < property.minLength) ||
      (property.maxLength !== undefined && value.length > property.maxLength)
    ) {
      fail('value-length', `Setting ${property.key} value length is out of bounds`);
    }
    if (property.pattern && !new RegExp(property.pattern).test(value)) {
      fail('value-pattern-mismatch', `Setting ${property.key} value fails its pattern`);
    }
  }
  if (Array.isArray(value) && property.itemsType) {
    for (const item of value) {
      if (!matchesType([property.itemsType], item)) {
        fail(
          'value-type-mismatch',
          `Setting ${property.key} items must be ${property.itemsType}, got ${typeOf(item)}`,
        );
        break;
      }
    }
  }
  return issues;
}

/** Whether a property's scope allows writing at `layer`, and why not. */
export function canWriteExtensionSetting(
  property: ExtensionSettingProperty,
  layer: ExtensionSettingLayer,
): { allowed: boolean; reason?: string | undefined } {
  const allowed = SCOPE_LAYERS[property.scope].includes(layer);
  return allowed
    ? { allowed }
    : {
        allowed,
        reason: `${property.scope}-scoped setting ${property.key} cannot be written at the ${layer} layer`,
      };
}

export interface ResolvedExtensionSetting {
  key: string;
  value: unknown;
  source: 'default' | ExtensionSettingLayer;
  modified: boolean;
  /** Per-layer values that survived validation, for an inspect view. */
  inspect: Partial<Record<'default' | ExtensionSettingLayer, unknown>>;
}

/**
 * Resolve effective values across layers. Unknown keys, schema-invalid
 * values and scope-forbidden layer writes are named and excluded, so a
 * bad layer never shadows a good lower one.
 */
export function resolveExtensionSettings(
  properties: ExtensionSettingProperty[],
  layers: Partial<Record<ExtensionSettingLayer, Record<string, unknown>>>,
): { resolved: ResolvedExtensionSetting[]; issues: ExtensionSettingsIssue[] } {
  const issues: ExtensionSettingsIssue[] = [];
  const byKey = new Map(properties.map((p) => [p.key, p]));
  const accepted = new Map<string, Partial<Record<ExtensionSettingLayer, unknown>>>();
  for (const layer of EXTENSION_SETTING_LAYERS) {
    for (const [key, value] of Object.entries(layers[layer] ?? {})) {
      const property = byKey.get(key);
      if (!property) {
        issues.push({
          code: 'unknown-setting-key',
          message: `No contributed setting named ${key} (${layer} layer)`,
          detail: key,
        });
        continue;
      }
      const write = canWriteExtensionSetting(property, layer);
      if (!write.allowed) {
        issues.push({
          code: 'scope-forbids-layer',
          message: write.reason ?? `Setting ${key} cannot be written at ${layer}`,
          detail: key,
        });
        continue;
      }
      const valueIssues = validateExtensionSettingValue(property, value);
      if (valueIssues.length > 0) {
        issues.push(...valueIssues);
        continue;
      }
      const entry = accepted.get(key) ?? {};
      entry[layer] = value;
      accepted.set(key, entry);
    }
  }
  const resolved = properties.map((property) => {
    const layerValues = accepted.get(property.key) ?? {};
    let value = property.defaultValue;
    let source: ResolvedExtensionSetting['source'] = 'default';
    for (const layer of EXTENSION_SETTING_LAYERS) {
      if (layer in layerValues) {
        value = layerValues[layer];
        source = layer;
      }
    }
    return {
      key: property.key,
      value,
      source,
      modified: source !== 'default',
      inspect: {
        ...(property.hasDefault ? { default: property.defaultValue } : {}),
        ...layerValues,
      },
    };
  });
  return { resolved, issues };
}

export interface ExtensionSettingRow {
  extensionId: string;
  sectionTitle: string;
  property: ExtensionSettingProperty;
  value: unknown;
  source: ResolvedExtensionSetting['source'];
  modified: boolean;
}

/**
 * The settings-editor model for every extension: rows grouped by
 * section, filtered by a VS Code-style query (`@ext:publisher.name`,
 * `@modified`, plain text over key/title/description/enum).
 */
export function buildExtensionSettingsUi(
  extensions: { id: string; displayName?: string | undefined; configuration: unknown }[],
  layers: Partial<Record<ExtensionSettingLayer, Record<string, unknown>>>,
  query = '',
): {
  rows: ExtensionSettingRow[];
  counts: { total: number; shown: number; modified: number };
  issues: ExtensionSettingsIssue[];
} {
  const issues: ExtensionSettingsIssue[] = [];
  const allRows: ExtensionSettingRow[] = [];
  for (const extension of extensions) {
    const parsed = parseExtensionConfiguration(extension.id, extension.configuration);
    issues.push(...parsed.issues);
    const properties = parsed.sections.flatMap((s) => s.properties);
    const { resolved, issues: resolveIssues } = resolveExtensionSettings(properties, layers);
    issues.push(...resolveIssues);
    const resolvedByKey = new Map(resolved.map((r) => [r.key, r]));
    for (const section of parsed.sections) {
      for (const property of section.properties) {
        const entry = resolvedByKey.get(property.key);
        if (!entry) continue;
        allRows.push({
          extensionId: extension.id,
          sectionTitle: extension.displayName ?? section.title,
          property,
          value: entry.value,
          source: entry.source,
          modified: entry.modified,
        });
      }
    }
  }
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = allRows.filter((row) =>
    tokens.every((token) => {
      if (token === '@modified') return row.modified;
      if (token.startsWith('@ext:')) return row.extensionId.toLowerCase() === token.slice(5);
      const haystack = [
        row.property.key,
        row.sectionTitle,
        row.property.description ?? '',
        row.property.markdownDescription ?? '',
        ...(row.property.enumDescriptions ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(token);
    }),
  );
  return {
    rows,
    counts: {
      total: allRows.length,
      shown: rows.length,
      modified: allRows.filter((r) => r.modified).length,
    },
    issues,
  };
}

export interface ExtensionBadgeItem {
  extensionId: string;
  kind: 'updates' | 'recommendations' | 'problems';
  count: number;
}

/**
 * Activity-bar badge for the Extensions view: summed counts, `99+`
 * cap, hidden at zero, tooltip naming each contributing kind.
 * Negative or fractional counts are refused by name.
 */
export function planExtensionBadges(items: ExtensionBadgeItem[]): {
  total: number;
  label: string;
  visible: boolean;
  tooltip: string;
  issues: ExtensionSettingsIssue[];
} {
  const issues: ExtensionSettingsIssue[] = [];
  const byKind = new Map<ExtensionBadgeItem['kind'], number>();
  for (const item of items) {
    if (!EXTENSION_ID.test(item.extensionId) || !Number.isInteger(item.count) || item.count < 0) {
      issues.push({
        code: 'invalid-badge-count',
        message: `Badge count for ${item.extensionId} must be a non-negative integer`,
        detail: item.extensionId,
      });
      continue;
    }
    byKind.set(item.kind, (byKind.get(item.kind) ?? 0) + item.count);
  }
  const total = [...byKind.values()].reduce((sum, n) => sum + n, 0);
  const tooltip = [...byKind.entries()]
    .filter(([, n]) => n > 0)
    .map(([kind, n]) => `${n} ${kind}`)
    .join(', ');
  return {
    total,
    label: total > 99 ? '99+' : String(total),
    visible: total > 0,
    tooltip,
    issues,
  };
}

export interface ExtensionNotificationRequest {
  extensionId: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  actions?: string[] | undefined;
  /** 0–100 for progress notifications; omitted means indeterminate. */
  progress?: number | undefined;
  modal?: boolean | undefined;
}

export interface PlannedExtensionNotification extends ExtensionNotificationRequest {
  /** Identical requests coalesced into this one. */
  occurrences: number;
}

const SEVERITY_RANK = { error: 0, warning: 1, info: 2 } as const;

/**
 * Notification plan: identical requests coalesce with an occurrence
 * count, errors surface before warnings before info (stable within a
 * severity), visible list caps with the overflow counted, and empty
 * messages / duplicate actions / out-of-range progress are named.
 */
export function planExtensionNotifications(
  requests: ExtensionNotificationRequest[],
  maxVisible = 3,
): {
  visible: PlannedExtensionNotification[];
  overflow: number;
  issues: ExtensionSettingsIssue[];
} {
  const issues: ExtensionSettingsIssue[] = [];
  const coalesced = new Map<string, PlannedExtensionNotification>();
  for (const request of requests) {
    if (!EXTENSION_ID.test(request.extensionId) || !request.message.trim()) {
      issues.push({
        code: 'invalid-notification',
        message: `Notification from ${request.extensionId} needs a valid id and message`,
        detail: request.extensionId,
      });
      continue;
    }
    const actions = request.actions ?? [];
    if (new Set(actions).size !== actions.length || actions.some((a) => !a.trim())) {
      issues.push({
        code: 'invalid-notification',
        message: `Notification from ${request.extensionId} has duplicate or empty actions`,
        detail: request.extensionId,
      });
      continue;
    }
    if (
      request.progress !== undefined &&
      (!Number.isFinite(request.progress) || request.progress < 0 || request.progress > 100)
    ) {
      issues.push({
        code: 'progress-out-of-range',
        message: `Progress for ${request.extensionId} must be 0-100, got ${request.progress}`,
        detail: request.extensionId,
      });
      continue;
    }
    const key = `${request.extensionId} ${request.severity} ${request.message}`;
    const existing = coalesced.get(key);
    if (existing) existing.occurrences += 1;
    else coalesced.set(key, { ...request, occurrences: 1 });
  }
  const ordered = [...coalesced.values()]
    .map((n, index) => ({ n, index }))
    .sort((a, b) => SEVERITY_RANK[a.n.severity] - SEVERITY_RANK[b.n.severity] || a.index - b.index)
    .map(({ n }) => n);
  const cap = Math.max(0, Math.floor(maxVisible));
  return {
    visible: ordered.slice(0, cap),
    overflow: Math.max(0, ordered.length - cap),
    issues,
  };
}

/** One-call surface plan the settings router exposes over MCP. */
export function planExtensionSettingsSurface(input: {
  extensions: { id: string; displayName?: string | undefined; configuration: unknown }[];
  layers?: Partial<Record<ExtensionSettingLayer, Record<string, unknown>>> | undefined;
  query?: string | undefined;
  badges?: ExtensionBadgeItem[] | undefined;
  notifications?: ExtensionNotificationRequest[] | undefined;
  maxVisibleNotifications?: number | undefined;
}) {
  const ui = buildExtensionSettingsUi(input.extensions, input.layers ?? {}, input.query ?? '');
  const badge = planExtensionBadges(input.badges ?? []);
  const notifications = planExtensionNotifications(
    input.notifications ?? [],
    input.maxVisibleNotifications ?? 3,
  );
  return {
    rows: ui.rows,
    counts: ui.counts,
    badge,
    notifications,
    issues: [...ui.issues, ...badge.issues, ...notifications.issues],
  };
}
