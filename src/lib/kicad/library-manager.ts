/**
 * Libraries + Plugin and Content Manager engine (slice 17, §11).
 *
 * Pure, server-side logic: `sym-lib-table` / `fp-lib-table` parse and
 * serialise, global-vs-project precedence, library-table integrity,
 * a unified symbol/footprint catalogue with parametric field filtering,
 * favourites/recent usage, PCM repository metadata with
 * install/update/remove planning and update checks, legacy `.lib` /
 * `.mod` migration, and embedded library copies for portability.
 * The official KiCad library index (nicknames + URIs) is bundled as
 * data; library contents load from file, directory, URL or git source.
 */
import type { EditableFootprint } from './footprint-editor';
import { atom, childLists, headOf, list, parseSexpr, scalarAt, serializeSexpr, str } from './sexpr';
import type { EditableSymbol } from './symbol-editor';

export type LibraryKind = 'symbol' | 'footprint';
export type LibraryScope = 'global' | 'project';

export interface LibraryTableEntry {
  nickname: string;
  uri: string;
  /** KiCad library type: KiCad, Legacy, Database, Github, … */
  type: string;
  options: string;
  description: string;
  visible: boolean;
  kind: LibraryKind;
  scope: LibraryScope;
}

const tableHead = (kind: LibraryKind) => (kind === 'symbol' ? 'sym_lib_table' : 'fp_lib_table');

export function parseLibraryTable(
  text: string,
  kind: LibraryKind,
  scope: LibraryScope,
): LibraryTableEntry[] {
  const root = parseSexpr(text);
  if (headOf(root) !== tableHead(kind)) {
    throw new Error(`Expected (${tableHead(kind)} …) library table`);
  }
  return childLists(root, 'lib').map((lib) => {
    const field = (name: string) => {
      const node = childLists(lib, name)[0];
      return node ? (scalarAt(node, 1) ?? '') : '';
    };
    return {
      nickname: field('name'),
      uri: field('uri'),
      type: field('type') || 'KiCad',
      options: field('options'),
      description: field('descr'),
      visible: field('disabled') !== 'yes',
      kind,
      scope,
    };
  });
}

export function serializeLibraryTable(entries: LibraryTableEntry[], kind: LibraryKind): string {
  const libs = entries
    .filter((entry) => entry.kind === kind)
    .map((entry) =>
      list(
        atom('lib'),
        list(atom('name'), str(entry.nickname)),
        list(atom('type'), str(entry.type)),
        list(atom('uri'), str(entry.uri)),
        list(atom('options'), str(entry.options)),
        list(atom('descr'), str(entry.description)),
        ...(entry.visible ? [] : [list(atom('disabled'), atom('yes'))]),
      ),
    );
  return `${serializeSexpr(list(atom(tableHead(kind)), ...libs))}\n`;
}

/** Project entries shadow global entries with the same nickname+kind. */
export function resolveLibraryTables(
  global: LibraryTableEntry[],
  project: LibraryTableEntry[],
): { effective: LibraryTableEntry[]; shadowed: LibraryTableEntry[] } {
  const projectKeys = new Set(project.map((entry) => `${entry.kind}:${entry.nickname}`));
  const shadowed = global.filter((entry) => projectKeys.has(`${entry.kind}:${entry.nickname}`));
  const effective = [
    ...global.filter((entry) => !projectKeys.has(`${entry.kind}:${entry.nickname}`)),
    ...project,
  ].sort((a, b) => a.kind.localeCompare(b.kind) || a.nickname.localeCompare(b.nickname));
  return { effective, shadowed };
}

export function upsertLibraryEntry(
  entries: LibraryTableEntry[],
  entry: LibraryTableEntry,
): LibraryTableEntry[] {
  const rest = entries.filter(
    (existing) =>
      !(
        existing.kind === entry.kind &&
        existing.scope === entry.scope &&
        existing.nickname === entry.nickname
      ),
  );
  return [...rest, entry];
}

export function removeLibraryEntry(
  entries: LibraryTableEntry[],
  kind: LibraryKind,
  scope: LibraryScope,
  nickname: string,
): LibraryTableEntry[] {
  return entries.filter(
    (entry) => !(entry.kind === kind && entry.scope === scope && entry.nickname === nickname),
  );
}

export type LibrarySourceKind = 'file' | 'directory' | 'url' | 'git';

export function libraryEntryFromSource(input: {
  source: LibrarySourceKind;
  uri: string;
  kind: LibraryKind;
  scope: LibraryScope;
  nickname?: string;
}): LibraryTableEntry {
  const uri = input.uri.trim();
  if (!uri) throw new Error('Library URI is required');
  if ((input.source === 'url' || input.source === 'git') && !/^https?:\/\//.test(uri)) {
    throw new Error(`${input.source} library source needs an http(s) URI`);
  }
  const base = uri.replace(/\/+$/, '').split('/').pop() ?? 'Library';
  const nickname =
    input.nickname?.trim() ||
    base
      .replace(/\.git$/i, '')
      .replace(/\.(kicad_sym|pretty|lib|mod)$/i, '')
      .replace(/[^A-Za-z0-9_.-]+/g, '_');
  return {
    nickname,
    uri,
    type: input.source === 'git' ? 'Github' : /\.(lib|mod)$/i.test(uri) ? 'Legacy' : 'KiCad',
    options: '',
    description: `Added from ${input.source}`,
    visible: true,
    kind: input.kind,
    scope: input.scope,
  };
}

export interface LibraryIntegrityIssue {
  severity: 'error' | 'warning';
  nickname: string;
  message: string;
}

export function checkLibraryIntegrity(
  entries: LibraryTableEntry[],
  availableUris?: string[],
): LibraryIntegrityIssue[] {
  const issues: LibraryIntegrityIssue[] = [];
  const seen = new Map<string, number>();
  for (const entry of entries) {
    const key = `${entry.scope}:${entry.kind}:${entry.nickname}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
    if (!entry.nickname.trim()) {
      issues.push({ severity: 'error', nickname: '', message: 'Library nickname is empty' });
    }
    if (/[:/\\]/.test(entry.nickname)) {
      issues.push({
        severity: 'error',
        nickname: entry.nickname,
        message: 'Nickname must not contain : / or \\ (libId separator)',
      });
    }
    if (!entry.uri.trim()) {
      issues.push({
        severity: 'error',
        nickname: entry.nickname,
        message: 'Library URI is empty',
      });
    } else if (availableUris && !availableUris.includes(entry.uri) && !entry.uri.includes('${')) {
      issues.push({
        severity: 'warning',
        nickname: entry.nickname,
        message: `Library file not found: ${entry.uri}`,
      });
    }
    if (entry.kind === 'symbol' && /\.pretty(\/|$)/.test(entry.uri)) {
      issues.push({
        severity: 'warning',
        nickname: entry.nickname,
        message: 'Symbol library URI points at a .pretty footprint directory',
      });
    }
    if (entry.kind === 'footprint' && /\.kicad_sym$/i.test(entry.uri)) {
      issues.push({
        severity: 'warning',
        nickname: entry.nickname,
        message: 'Footprint library URI points at a .kicad_sym symbol file',
      });
    }
  }
  for (const [key, count] of seen) {
    if (count > 1) {
      issues.push({
        severity: 'error',
        nickname: key.split(':').pop() ?? key,
        message: `Duplicate nickname in the same table (${count} entries)`,
      });
    }
  }
  return issues;
}

/** Official KiCad library index: nickname + stock URI, searchable. */
const OFFICIAL_SYMBOL_LIBRARIES = [
  'Device',
  'power',
  'Amplifier_Operational',
  'Amplifier_Instrumentation',
  'Analog_ADC',
  'Analog_DAC',
  'Connector',
  'Connector_Generic',
  'Diode',
  'Driver_FET',
  'Driver_LED',
  'Interface_USB',
  'LED',
  'Logic_74xx',
  'MCU_Microchip_ATmega',
  'MCU_ST_STM32F1',
  'Memory_Flash',
  'Oscillator',
  'Regulator_Linear',
  'Regulator_Switching',
  'RF_Module',
  'Sensor_Temperature',
  'Switch',
  'Transistor_BJT',
  'Transistor_FET',
];
const OFFICIAL_FOOTPRINT_LIBRARIES = [
  'Resistor_SMD',
  'Capacitor_SMD',
  'Inductor_SMD',
  'LED_SMD',
  'Diode_SMD',
  'Package_SO',
  'Package_QFP',
  'Package_DFN_QFN',
  'Package_BGA',
  'Package_DIP',
  'Connector_PinHeader_2.54mm',
  'Connector_USB',
  'Crystal',
  'Button_Switch_SMD',
  'MountingHole',
  'TestPoint',
];

export function officialLibraryIndex(): LibraryTableEntry[] {
  return [
    ...OFFICIAL_SYMBOL_LIBRARIES.map((nickname) => ({
      nickname,
      uri: `\${KICAD9_SYMBOL_DIR}/${nickname}.kicad_sym`,
      type: 'KiCad',
      options: '',
      description: 'Official KiCad symbol library',
      visible: true,
      kind: 'symbol' as const,
      scope: 'global' as const,
    })),
    ...OFFICIAL_FOOTPRINT_LIBRARIES.map((nickname) => ({
      nickname,
      uri: `\${KICAD9_FOOTPRINT_DIR}/${nickname}.pretty`,
      type: 'KiCad',
      options: '',
      description: 'Official KiCad footprint library',
      visible: true,
      kind: 'footprint' as const,
      scope: 'global' as const,
    })),
  ];
}

/* ------------------------------------------------------------------ */
/* Unified catalogue + parametric search                               */
/* ------------------------------------------------------------------ */

export interface CatalogueItem {
  kind: LibraryKind;
  libId: string;
  library: string;
  name: string;
  description: string;
  keywords: string;
  fields: Record<string, string>;
  datasheet: string;
  footprint: string;
  model3d: string;
  pinCount: number;
  favourite: boolean;
  recentAt: number | null;
}

export interface UsageState {
  favourites: string[];
  recent: Array<{ libId: string; at: number }>;
}

export const emptyUsage = (): UsageState => ({ favourites: [], recent: [] });

export function toggleFavourite(state: UsageState, libId: string): UsageState {
  return {
    ...state,
    favourites: state.favourites.includes(libId)
      ? state.favourites.filter((id) => id !== libId)
      : [...state.favourites, libId],
  };
}

export function recordRecent(state: UsageState, libId: string, at: number): UsageState {
  return {
    ...state,
    recent: [{ libId, at }, ...state.recent.filter((entry) => entry.libId !== libId)].slice(0, 50),
  };
}

export function buildCatalogue(
  symbols: EditableSymbol[],
  footprints: EditableFootprint[],
  usage: UsageState = emptyUsage(),
): CatalogueItem[] {
  const recentAt = new Map(usage.recent.map((entry) => [entry.libId, entry.at]));
  const decorate = (item: Omit<CatalogueItem, 'favourite' | 'recentAt'>): CatalogueItem => ({
    ...item,
    favourite: usage.favourites.includes(item.libId),
    recentAt: recentAt.get(item.libId) ?? null,
  });
  return [
    ...symbols.map((symbol) =>
      decorate({
        kind: 'symbol' as const,
        libId: symbol.libId,
        library: symbol.libId.split(':')[0] ?? '',
        name: symbol.name,
        description: symbol.description,
        keywords: symbol.keywords,
        fields: Object.fromEntries(symbol.fields.map((field) => [field.name, field.value])),
        datasheet: symbol.datasheet === '~' ? '' : symbol.datasheet,
        footprint: symbol.footprint,
        model3d: '',
        pinCount: symbol.pins.length,
      }),
    ),
    ...footprints.map((footprint) =>
      decorate({
        kind: 'footprint' as const,
        libId: footprint.libId,
        library: footprint.library,
        name: footprint.name,
        description: footprint.description,
        keywords: footprint.keywords,
        fields: { Type: footprint.type, Pads: String(footprint.pads.length) },
        datasheet: '',
        footprint: footprint.libId,
        model3d: footprint.models[0]?.path ?? '',
        pinCount: footprint.pads.length,
      }),
    ),
  ];
}

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Engineering value: 10k, 4.7u, 100n, 1meg, plain numbers. */
export function parseEngineeringValue(text: string): number | null {
  const match = text
    .trim()
    .match(/^([+-]?\d+(?:\.\d+)?)\s*(meg|[fpnumkKMG])?/);
  if (!match) return null;
  const scale: Record<string, number> = {
    f: 1e-15,
    p: 1e-12,
    n: 1e-9,
    u: 1e-6,
    m: 1e-3,
    k: 1e3,
    K: 1e3,
    M: 1e6,
    meg: 1e6,
    G: 1e9,
  };
  return Number(match[1]) * (match[2] ? (scale[match[2]] ?? 1) : 1);
}

function fieldMatches(value: string, filter: string): boolean {
  const range = filter.match(/^(.+?)\.\.(.+)$/);
  if (range) {
    const actual = parseEngineeringValue(value);
    const low = parseEngineeringValue(range[1] ?? '');
    const high = parseEngineeringValue(range[2] ?? '');
    return actual !== null && low !== null && high !== null && actual >= low && actual <= high;
  }
  const compare = filter.match(/^(>=|<=|>|<)\s*(.+)$/);
  if (compare) {
    const actual = parseEngineeringValue(value);
    const bound = parseEngineeringValue(compare[2] ?? '');
    if (actual === null || bound === null) return false;
    if (compare[1] === '>=') return actual >= bound;
    if (compare[1] === '<=') return actual <= bound;
    if (compare[1] === '>') return actual > bound;
    return actual < bound;
  }
  return fold(value).includes(fold(filter));
}

export interface CatalogueFilters {
  kind?: LibraryKind;
  library?: string;
  /** Parametric field filters, e.g. { Value: '1k..10k', MPN: 'RC0603' }. */
  fields?: Record<string, string>;
  hasDatasheet?: boolean;
  hasModel3d?: boolean;
  favouritesOnly?: boolean;
}

export function searchCatalogue(
  items: CatalogueItem[],
  query: string,
  filters: CatalogueFilters = {},
): CatalogueItem[] {
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  const scored: Array<{ item: CatalogueItem; score: number }> = [];
  for (const item of items) {
    if (filters.kind && item.kind !== filters.kind) continue;
    if (filters.library && item.library !== filters.library) continue;
    if (filters.hasDatasheet && !item.datasheet) continue;
    if (filters.hasModel3d && !item.model3d) continue;
    if (filters.favouritesOnly && !item.favourite) continue;
    let fieldsOk = true;
    for (const [field, filter] of Object.entries(filters.fields ?? {})) {
      const value =
        item.fields[field] ??
        Object.entries(item.fields).find(([name]) => fold(name) === fold(field))?.[1] ??
        '';
      if (!fieldMatches(value, filter)) fieldsOk = false;
    }
    if (!fieldsOk) continue;
    const haystack = fold(
      [
        item.libId,
        item.name,
        item.description,
        item.keywords,
        item.footprint,
        ...Object.entries(item.fields).map(([name, value]) => `${name} ${value}`),
      ].join(' '),
    );
    if (!tokens.every((token) => haystack.includes(token))) continue;
    let score = 0;
    const name = fold(item.name);
    for (const token of tokens) {
      if (name === token) score += 100;
      else if (name.startsWith(token)) score += 50;
      else if (name.includes(token)) score += 25;
      else score += 5;
    }
    if (item.favourite) score += 10;
    if (item.recentAt) score += 3;
    scored.push({ item, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.item.libId.localeCompare(b.item.libId))
    .map((entry) => entry.item);
}

/** Embedded copies of the named items, for project portability. */
export function embeddedLibraryCopy<T extends { libId: string }>(
  items: T[],
  libIds: string[],
): { embedded: T[]; missing: string[] } {
  const byId = new Map(items.map((item) => [item.libId, item]));
  const embedded: T[] = [];
  const missing: string[] = [];
  for (const libId of [...new Set(libIds)]) {
    const item = byId.get(libId);
    if (item) embedded.push(structuredClone(item));
    else missing.push(libId);
  }
  return { embedded, missing };
}

/* ------------------------------------------------------------------ */
/* Plugin and Content Manager                                          */
/* ------------------------------------------------------------------ */

export type PcmPackageType = 'symbol' | 'footprint' | '3d' | 'plugin' | 'fabrication';

export interface PcmVersion {
  version: string;
  /** Minimum KiCad version, e.g. "8.0". */
  kicadVersion: string;
  downloadUrl: string;
  sha256: string;
  downloadSize: number;
}

export interface PcmPackage {
  identifier: string;
  name: string;
  description: string;
  type: PcmPackageType;
  author: string;
  licence: string;
  tags: string[];
  versions: PcmVersion[];
}

export interface InstalledPackage {
  identifier: string;
  version: string;
  type: PcmPackageType;
  installedAt: number;
}

const PCM_TYPES = new Set(['symbol', 'footprint', '3d', 'plugin', 'fabrication']);

export function parsePcmRepository(text: string): { packages: PcmPackage[]; errors: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { packages: [], errors: ['Repository metadata is not valid JSON'] };
  }
  const list = (raw as { packages?: unknown[] })?.packages;
  if (!Array.isArray(list)) return { packages: [], errors: ['Repository has no packages array'] };
  const packages: PcmPackage[] = [];
  const errors: string[] = [];
  for (const entry of list) {
    const pkg = entry as Record<string, unknown>;
    const identifier = String(pkg.identifier ?? '');
    if (!identifier) {
      errors.push('Package without identifier skipped');
      continue;
    }
    const type = String(pkg.type ?? '');
    if (!PCM_TYPES.has(type)) {
      errors.push(`${identifier}: unknown package type "${type}" skipped`);
      continue;
    }
    const versions = (Array.isArray(pkg.versions) ? pkg.versions : []).map((version) => {
      const v = version as Record<string, unknown>;
      return {
        version: String(v.version ?? ''),
        kicadVersion: String(v.kicad_version ?? v.kicadVersion ?? ''),
        downloadUrl: String(v.download_url ?? v.downloadUrl ?? ''),
        sha256: String(v.download_sha256 ?? v.sha256 ?? ''),
        downloadSize: Number(v.download_size ?? v.downloadSize ?? 0) || 0,
      };
    });
    if (versions.length === 0 || versions.some((version) => !version.version)) {
      errors.push(`${identifier}: no usable versions skipped`);
      continue;
    }
    const author = pkg.author as { name?: string } | string | undefined;
    const licence = pkg.license ?? pkg.licence;
    packages.push({
      identifier,
      name: String(pkg.name ?? identifier),
      description: String(pkg.description ?? ''),
      type: type as PcmPackageType,
      author: typeof author === 'string' ? author : (author?.name ?? ''),
      licence: typeof licence === 'string' ? licence : '',
      tags: Array.isArray(pkg.tags) ? pkg.tags.map(String) : [],
      versions,
    });
  }
  return { packages, errors };
}

export function compareVersions(a: string, b: string): number {
  const parts = (version: string) =>
    version
      .replace(/^v/i, '')
      .split(/[.+-]/)
      .map((part) => Number.parseInt(part, 10) || 0);
  const left = parts(a);
  const right = parts(b);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export interface PcmPlan {
  action: 'install' | 'update' | 'remove' | 'none';
  identifier: string;
  fromVersion: string | null;
  toVersion: string | null;
  compatible: boolean;
  reason: string;
}

export function planPcmOperation(
  installed: InstalledPackage[],
  pkg: PcmPackage,
  options: { version?: string; remove?: boolean; kicadVersion?: string } = {},
): PcmPlan {
  const current = installed.find((entry) => entry.identifier === pkg.identifier);
  if (options.remove) {
    return {
      action: current ? 'remove' : 'none',
      identifier: pkg.identifier,
      fromVersion: current?.version ?? null,
      toVersion: null,
      compatible: true,
      reason: current ? 'Remove installed package' : 'Package is not installed',
    };
  }
  const kicadVersion = options.kicadVersion ?? '9.0';
  const candidates = [...pkg.versions]
    .filter(
      (version) =>
        !version.kicadVersion || compareVersions(version.kicadVersion, kicadVersion) <= 0,
    )
    .sort((a, b) => compareVersions(b.version, a.version));
  const target = options.version
    ? pkg.versions.find((version) => version.version === options.version)
    : candidates[0];
  if (!target) {
    return {
      action: 'none',
      identifier: pkg.identifier,
      fromVersion: current?.version ?? null,
      toVersion: null,
      compatible: false,
      reason: options.version
        ? `Version ${options.version} not in repository`
        : `No version compatible with KiCad ${kicadVersion}`,
    };
  }
  const compatible =
    !target.kicadVersion || compareVersions(target.kicadVersion, kicadVersion) <= 0;
  if (current && compareVersions(current.version, target.version) === 0) {
    return {
      action: 'none',
      identifier: pkg.identifier,
      fromVersion: current.version,
      toVersion: target.version,
      compatible,
      reason: 'Already at the selected version',
    };
  }
  return {
    action: current ? 'update' : 'install',
    identifier: pkg.identifier,
    fromVersion: current?.version ?? null,
    toVersion: target.version,
    compatible,
    reason: compatible
      ? current
        ? `Update ${current.version} → ${target.version}`
        : `Install ${target.version}`
      : `Needs KiCad ${target.kicadVersion}`,
  };
}

export function applyPcmPlan(
  installed: InstalledPackage[],
  pkg: PcmPackage,
  plan: PcmPlan,
  now: number,
): InstalledPackage[] {
  if (plan.action === 'none') return installed;
  const rest = installed.filter((entry) => entry.identifier !== pkg.identifier);
  if (plan.action === 'remove') return rest;
  if (!plan.compatible || !plan.toVersion) {
    throw new Error(`Cannot ${plan.action} ${pkg.identifier}: ${plan.reason}`);
  }
  return [
    ...rest,
    { identifier: pkg.identifier, version: plan.toVersion, type: pkg.type, installedAt: now },
  ];
}

export function checkPcmUpdates(
  installed: InstalledPackage[],
  packages: PcmPackage[],
  kicadVersion = '9.0',
): Array<{ identifier: string; name: string; fromVersion: string; toVersion: string }> {
  const updates = [];
  for (const entry of installed) {
    const pkg = packages.find((candidate) => candidate.identifier === entry.identifier);
    if (!pkg) continue;
    const plan = planPcmOperation(installed, pkg, { kicadVersion });
    if (plan.action === 'update' && plan.toVersion) {
      updates.push({
        identifier: entry.identifier,
        name: pkg.name,
        fromVersion: entry.version,
        toVersion: plan.toVersion,
      });
    }
  }
  return updates;
}

/* ------------------------------------------------------------------ */
/* Legacy .lib / .mod migration                                        */
/* ------------------------------------------------------------------ */

export interface LegacyMigration {
  symbols: Array<{
    name: string;
    referencePrefix: string;
    description: string;
    footprint: string;
    datasheet: string;
    pins: Array<{ number: string; name: string; x: number; y: number; electricalType: string }>;
  }>;
  footprints: Array<{
    name: string;
    description: string;
    pads: Array<{
      number: string;
      x: number;
      y: number;
      width: number;
      height: number;
      drill: number;
      type: 'smd' | 'thru_hole';
    }>;
  }>;
  report: string[];
}

const LEGACY_PIN_TYPES: Record<string, string> = {
  I: 'input',
  O: 'output',
  B: 'bidirectional',
  T: 'tri_state',
  P: 'passive',
  U: 'unspecified',
  W: 'power_in',
  w: 'power_out',
  C: 'open_collector',
  E: 'open_emitter',
  N: 'no_connect',
};

/** Legacy EESchema `.lib`: DEF/F0-F3/DRAW X-pin blocks, mils → mm. */
export function migrateLegacySymbolLibrary(text: string): LegacyMigration {
  const symbols: LegacyMigration['symbols'] = [];
  const report: string[] = [];
  let current: LegacyMigration['symbols'][number] | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('DEF ')) {
      const parts = line.split(/\s+/);
      current = {
        name: parts[1] ?? '',
        referencePrefix: parts[2] ?? 'U',
        description: '',
        footprint: '',
        datasheet: '',
        pins: [],
      };
      symbols.push(current);
    } else if (current && /^F[0-3]\s/.test(line)) {
      const match = line.match(/^F(\d)\s+"([^"]*)"/);
      if (match) {
        if (match[1] === '2') current.footprint = match[2] ?? '';
        if (match[1] === '3') current.datasheet = match[2] ?? '';
      }
    } else if (current && line.startsWith('D ')) {
      current.description = line.slice(2).trim();
    } else if (current && line.startsWith('X ')) {
      // X name number x y length orientation … electrical-type
      const parts = line.split(/\s+/);
      const mil = (value: string | undefined) => (Number(value) || 0) * 0.0254;
      current.pins.push({
        name: parts[1] ?? '~',
        number: parts[2] ?? '',
        x: mil(parts[3]),
        y: mil(parts[4]),
        electricalType: LEGACY_PIN_TYPES[parts[11] ?? ''] ?? 'passive',
      });
    } else if (line.startsWith('ENDDEF')) {
      current = null;
    }
  }
  report.push(`Migrated ${symbols.length} legacy symbol(s) from .lib (mils converted to mm)`);
  return { symbols, footprints: [], report };
}

/** Legacy Pcbnew `.mod`: $MODULE/$PAD blocks, deci-mils → mm. */
export function migrateLegacyFootprintLibrary(text: string): LegacyMigration {
  const footprints: LegacyMigration['footprints'] = [];
  const report: string[] = [];
  let current: LegacyMigration['footprints'][number] | null = null;
  let pad: LegacyMigration['footprints'][number]['pads'][number] | null = null;
  const deciMil = (value: string | undefined) => ((Number(value) || 0) / 10) * 0.0254;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('$MODULE ')) {
      current = { name: line.slice(8).trim(), description: '', pads: [] };
      footprints.push(current);
    } else if (current && line.startsWith('Cd ')) {
      current.description = line.slice(3).trim();
    } else if (current && line === '$PAD') {
      pad = { number: '', x: 0, y: 0, width: 0, height: 0, drill: 0, type: 'smd' };
      current.pads.push(pad);
    } else if (pad && line.startsWith('Sh ')) {
      // Sh "number" shape width height …
      const match = line.match(/^Sh\s+"([^"]*)"\s+\S+\s+(\S+)\s+(\S+)/);
      if (match) {
        pad.number = match[1] ?? '';
        pad.width = deciMil(match[2]);
        pad.height = deciMil(match[3]);
      }
    } else if (pad && line.startsWith('Dr ')) {
      pad.drill = deciMil(line.split(/\s+/)[1]);
      if (pad.drill > 0) pad.type = 'thru_hole';
    } else if (pad && line.startsWith('Po ')) {
      const parts = line.split(/\s+/);
      pad.x = deciMil(parts[1]);
      pad.y = deciMil(parts[2]);
    } else if (line === '$EndPAD') {
      pad = null;
    } else if (line.startsWith('$EndMODULE')) {
      current = null;
    }
  }
  report.push(
    `Migrated ${footprints.length} legacy footprint(s) from .mod (deci-mils converted to mm)`,
  );
  return { symbols: [], footprints, report };
}
