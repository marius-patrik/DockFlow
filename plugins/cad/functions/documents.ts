import {
  type CadCustomProperty,
  type CadDesign,
  type CadDisplayUnit,
  type CadDocumentMeta,
  defaultCadDesign,
} from './cad-types';

/**
 * Documents & projects engine (Fusion parity §1): templates, library
 * search/recent/pinned/trash semantics, design properties, document
 * settings with display-unit conversion, server-generated thumbnails,
 * autosave + crash-recovery decisions. Pure — the server procedures in
 * `packages/server/src/cad-documents.ts` and the panel share this exactly.
 */

export const CAD_RECOVERY_PREFIX = '__recovery__:';

export function defaultCadDocumentMeta(): CadDocumentMeta {
  return {
    partNumber: '',
    description: '',
    project: '',
    folder: '',
    projectArchived: false,
    pinned: false,
    hiddenFromRecent: false,
    readOnly: false,
    directModelling: false,
    settings: {
      displayUnit: 'mm',
      fractionalInches: false,
      precision: 2,
      orientation: 'z-up',
      standard: 'iso',
    },
    customProperties: [],
    autosave: { enabled: true, intervalMinutes: 5 },
  };
}

export const DISPLAY_UNITS: CadDisplayUnit[] = ['mm', 'cm', 'm', 'in', 'ft'];
export const PROPERTY_KINDS: CadCustomProperty['kind'][] = ['text', 'number', 'date', 'yes-no'];

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

/** Junk-tolerant repair of stored document metadata. */
export function normalizeCadDocumentMeta(raw: unknown): CadDocumentMeta {
  const base = defaultCadDocumentMeta();
  if (!raw || typeof raw !== 'object') return base;
  const meta = raw as Partial<CadDocumentMeta>;
  const settings = (meta.settings ?? {}) as Partial<CadDocumentMeta['settings']>;
  const autosave = (meta.autosave ?? {}) as Partial<CadDocumentMeta['autosave']>;
  const seen = new Set<string>();
  const customProperties: CadCustomProperty[] = [];
  for (const entry of Array.isArray(meta.customProperties) ? meta.customProperties : []) {
    if (!entry || typeof entry !== 'object') continue;
    const name = text((entry as CadCustomProperty).name, 80).trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const kind = PROPERTY_KINDS.includes((entry as CadCustomProperty).kind)
      ? (entry as CadCustomProperty).kind
      : 'text';
    customProperties.push({ name, kind, value: text((entry as CadCustomProperty).value, 500) });
    if (customProperties.length >= 50) break;
  }
  return {
    partNumber: text(meta.partNumber, 100),
    description: text(meta.description, 2000),
    project: text(meta.project, 120).trim(),
    folder: text(meta.folder, 200).trim(),
    projectArchived: meta.projectArchived === true,
    pinned: meta.pinned === true,
    trashedAt: typeof meta.trashedAt === 'string' ? meta.trashedAt : undefined,
    hiddenFromRecent: meta.hiddenFromRecent === true,
    readOnly: meta.readOnly === true,
    directModelling: meta.directModelling === true,
    templateId: typeof meta.templateId === 'string' ? meta.templateId.slice(0, 60) : undefined,
    lastOpenedAt: typeof meta.lastOpenedAt === 'string' ? meta.lastOpenedAt : undefined,
    settings: {
      displayUnit: DISPLAY_UNITS.includes(settings.displayUnit as CadDisplayUnit)
        ? (settings.displayUnit as CadDisplayUnit)
        : 'mm',
      fractionalInches: settings.fractionalInches === true,
      precision: Math.round(clamp(settings.precision, 0, 6, 2)),
      orientation: settings.orientation === 'y-up' ? 'y-up' : 'z-up',
      standard: settings.standard === 'asme' ? 'asme' : 'iso',
    },
    customProperties,
    autosave: {
      enabled: autosave.enabled !== false,
      intervalMinutes: Math.round(clamp(autosave.intervalMinutes, 1, 120, 5)),
    },
  };
}

/** Validate custom property values against their declared kind. */
export function validateCustomProperties(
  properties: CadCustomProperty[],
): Array<{ name: string; error: string }> {
  const errors: Array<{ name: string; error: string }> = [];
  for (const property of properties) {
    const value = property.value.trim();
    if (property.kind === 'number' && value !== '' && !Number.isFinite(Number(value))) {
      errors.push({ name: property.name, error: 'not a number' });
    } else if (property.kind === 'date' && value !== '' && Number.isNaN(Date.parse(value))) {
      errors.push({ name: property.name, error: 'not a date' });
    } else if (property.kind === 'yes-no' && !['', 'yes', 'no'].includes(value.toLowerCase())) {
      errors.push({ name: property.name, error: 'must be yes or no' });
    }
  }
  return errors;
}

/* ---------------- display units ---------------- */

export const MM_PER_UNIT: Record<CadDisplayUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
};

export function cadLengthInUnit(mm: number, unit: CadDisplayUnit): number {
  return mm / MM_PER_UNIT[unit];
}

export function cadLengthToMm(value: number, unit: CadDisplayUnit): number {
  return value * MM_PER_UNIT[unit];
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Format an internal mm length in the document display unit. */
export function formatCadLength(
  mm: number,
  settings: Pick<CadDocumentMeta['settings'], 'displayUnit' | 'fractionalInches' | 'precision'>,
): string {
  const unit = settings.displayUnit;
  if (unit === 'in' && settings.fractionalInches) {
    const total64 = Math.round((mm / 25.4) * 64);
    const sign = total64 < 0 ? '-' : '';
    const abs = Math.abs(total64);
    const whole = Math.floor(abs / 64);
    const remainder = abs % 64;
    if (remainder === 0) return `${sign}${whole} in`;
    const divisor = gcd(remainder, 64);
    const fraction = `${remainder / divisor}/${64 / divisor}`;
    return whole > 0 ? `${sign}${whole} ${fraction} in` : `${sign}${fraction} in`;
  }
  const value = cadLengthInUnit(mm, unit);
  return `${value.toFixed(settings.precision)} ${unit}`;
}

/** Parse a typed length ("12.5", "1 1/2 in", "3cm", "2'") into mm. */
export function parseCadLength(input: string, fallbackUnit: CadDisplayUnit): number | null {
  const trimmed = input.trim().toLowerCase().replace(',', '.');
  if (!trimmed) return null;
  const unitMatch = trimmed.match(/(mm|cm|m|in|ft|"|')\s*$/);
  const unitToken = unitMatch?.[1];
  const unit: CadDisplayUnit =
    unitToken === '"'
      ? 'in'
      : unitToken === "'"
        ? 'ft'
        : ((unitToken as CadDisplayUnit) ?? fallbackUnit);
  const numeric = (unitMatch ? trimmed.slice(0, unitMatch.index) : trimmed).trim();
  const fraction = numeric.match(/^(-?\d+)?\s*(?:(\d+)\s*\/\s*(\d+))?$/);
  if (
    fraction &&
    (fraction[2] !== undefined || fraction[1] !== undefined) &&
    numeric.includes('/')
  ) {
    const whole = fraction[1] ? Number(fraction[1]) : 0;
    const denominator = Number(fraction[3]);
    if (!denominator) return null;
    const sign = whole < 0 ? -1 : 1;
    return cadLengthToMm(whole + sign * (Number(fraction[2]) / denominator), unit);
  }
  const value = Number(numeric);
  return Number.isFinite(value) ? cadLengthToMm(value, unit) : null;
}

/* ---------------- templates ---------------- */

export interface CadTemplate {
  id: string;
  name: string;
  description: string;
  kind: 'parametric' | 'direct' | 'sheet-metal' | 'drawing' | 'manufacturing' | 'electronics';
}

export const CAD_TEMPLATES: [CadTemplate, ...CadTemplate[]] = [
  {
    id: 'parametric-metric',
    name: 'Parametric design (metric, ISO)',
    description: 'Timeline on, mm, ISO standard, aluminium 6061, wall parameter preset.',
    kind: 'parametric',
  },
  {
    id: 'parametric-inch',
    name: 'Parametric design (inch, ASME)',
    description: 'Timeline on, fractional inches, ASME standard, Y-up.',
    kind: 'parametric',
  },
  {
    id: 'direct-modelling',
    name: 'Direct modelling (timeline off)',
    description: 'Do-not-capture mode: edits apply without timeline history.',
    kind: 'direct',
  },
  {
    id: 'sheet-metal',
    name: 'Sheet-metal design',
    description: 'Default rule preset: 1.5 mm steel, bend radius = thickness, K-factor 0.44.',
    kind: 'sheet-metal',
  },
  {
    id: 'drawing',
    name: 'Drawing from design',
    description: 'Parametric design with an ISO A3 drawing sheet ready to generate views.',
    kind: 'drawing',
  },
  {
    id: 'manufacturing',
    name: 'Manufacturing setup',
    description: 'Parametric design with a milling setup (stock from body) ready for CAM.',
    kind: 'manufacturing',
  },
  {
    id: 'electronics',
    name: 'Electronics-linked design',
    description: 'Mechanical design with a linked PCB outline for enclosure fit work.',
    kind: 'electronics',
  },
];

/** Build a fresh design document from a template id (unknown = parametric). */
export function cadDesignFromTemplate(templateId: string): CadDesign {
  const template = CAD_TEMPLATES.find((entry) => entry.id === templateId) ?? CAD_TEMPLATES[0];
  const design = defaultCadDesign();
  const meta = defaultCadDocumentMeta();
  meta.templateId = template.id;
  design.documentMeta = meta;
  design.bodyMaterialId = 'aluminium-6061';
  design.parameters = [{ name: 'wall', value: 3, unit: 'mm', comment: 'Wall thickness' }];
  if (template.id === 'parametric-inch') {
    meta.settings = {
      displayUnit: 'in',
      fractionalInches: true,
      precision: 3,
      orientation: 'y-up',
      standard: 'asme',
    };
  } else if (template.kind === 'direct') {
    meta.directModelling = true;
  } else if (template.kind === 'sheet-metal') {
    design.sheetMetalRule = {
      name: 'Steel 1.5 mm',
      material: 'steel',
      thickness: 1.5,
      bendRadius: 1.5,
      kFactor: 0.44,
      reliefShape: 'rectangular',
      reliefWidth: 1.5,
      reliefDepth: 1.5,
      density: 7.85,
    };
  } else if (template.kind === 'drawing') {
    design.drawings = [
      {
        id: 'drawing-1',
        name: 'Drawing1',
        standard: 'ISO',
        source: 'design',
        sheets: [
          {
            id: 'sheet-1',
            name: 'Sheet1',
            preset: 'A3',
            orientation: 'landscape',
            titleBlock: { template: 'iso', fields: {} },
          },
        ],
        views: [],
        dimensions: [],
        annotations: [],
      },
    ];
  } else if (template.kind === 'manufacturing') {
    design.camSetups = [
      {
        id: 'setup-1',
        name: 'Setup1',
        stock: { kind: 'from-body', sizeMm: [0, 0, 0], offsetMm: [2, 2, 2] },
        wcs: { originMm: [0, 0, 0], axes: 'xyz' },
        machineId: 'generic-3axis',
        materialId: 'aluminium-6061',
        operations: [],
      },
    ];
  } else if (template.kind === 'electronics') {
    design.electronicsLinks = [
      {
        id: 'pcb-1',
        name: 'PCB',
        source: 'sketch',
        outline: [
          [-40, -25],
          [40, -25],
          [40, 25],
          [-40, 25],
        ],
        thicknessMm: 1.6,
        components: [],
        keepOuts: [],
        placement: { origin: [0, 0, 0], rotationDeg: 0 },
        enclosureClearanceMm: 2,
      },
    ];
  }
  return design;
}

/* ---------------- library ---------------- */

export interface CadLibraryEntry {
  id: number;
  name: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  meta: CadDocumentMeta;
  materialId: string | null;
  featureCount: number;
  thumbnailSvg: string;
}

export interface CadLibraryQuery {
  search?: string | undefined;
  project?: string | undefined;
  folder?: string | undefined;
  includeTrashed?: boolean | undefined;
  includeArchived?: boolean | undefined;
  modifiedAfter?: string | undefined;
  modifiedBefore?: string | undefined;
}

function fold(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Search/filter/sort the account library: pinned first, then recent. */
export function searchCadLibrary(
  entries: CadLibraryEntry[],
  query: CadLibraryQuery = {},
): CadLibraryEntry[] {
  const needle = fold((query.search ?? '').trim());
  const filtered = entries.filter((entry) => {
    if (!query.includeTrashed && entry.meta.trashedAt) return false;
    if (!query.includeArchived && entry.meta.projectArchived) return false;
    if (query.project !== undefined && entry.meta.project !== query.project) return false;
    if (query.folder !== undefined && entry.meta.folder !== query.folder) return false;
    if (query.modifiedAfter && entry.updatedAt < query.modifiedAfter) return false;
    if (query.modifiedBefore && entry.updatedAt > query.modifiedBefore) return false;
    if (!needle) return true;
    const haystack = fold(
      [
        entry.name,
        entry.meta.partNumber,
        entry.meta.description,
        entry.meta.project,
        entry.meta.folder,
        entry.materialId ?? '',
        entry.ownerId,
        ...entry.meta.customProperties.map((property) => `${property.name} ${property.value}`),
      ].join(' '),
    );
    return needle.split(/\s+/).every((token) => haystack.includes(token));
  });
  return filtered.sort((a, b) => {
    if (a.meta.pinned !== b.meta.pinned) return a.meta.pinned ? -1 : 1;
    const aSeen = a.meta.lastOpenedAt ?? a.updatedAt;
    const bSeen = b.meta.lastOpenedAt ?? b.updatedAt;
    return bSeen.localeCompare(aSeen);
  });
}

/** Recent designs: opened (or updated) newest first, minus cleared ones. */
export function cadRecentDesigns(entries: CadLibraryEntry[], limit = 10): CadLibraryEntry[] {
  return searchCadLibrary(entries)
    .filter((entry) => !entry.meta.hiddenFromRecent)
    .slice(0, Math.max(0, limit));
}

/** Project/folder tree summary for the library browser. */
export function cadProjectTree(entries: CadLibraryEntry[]): Array<{
  project: string;
  archived: boolean;
  folders: string[];
  designCount: number;
}> {
  const projects = new Map<string, { archived: boolean; folders: Set<string>; count: number }>();
  for (const entry of entries) {
    if (entry.meta.trashedAt) continue;
    const project = entry.meta.project || 'Untitled project';
    const bucket = projects.get(project) ?? { archived: false, folders: new Set(), count: 0 };
    bucket.archived = bucket.archived || entry.meta.projectArchived;
    if (entry.meta.folder) bucket.folders.add(entry.meta.folder);
    bucket.count += 1;
    projects.set(project, bucket);
  }
  return [...projects.entries()]
    .map(([project, bucket]) => ({
      project,
      archived: bucket.archived,
      folders: [...bucket.folders].sort(),
      designCount: bucket.count,
    }))
    .sort((a, b) => a.project.localeCompare(b.project));
}

/* ---------------- thumbnail ---------------- */

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Server-generated design thumbnail: isometric-ish wireframe of the
 * first sketch profile extruded by the first extrude depth. Derived
 * from the saved document, so it refreshes on every save.
 */
export function cadDesignThumbnailSvg(design: CadDesign, name = ''): string {
  const sketch = design.features.find((feature) => feature.kind === 'sketch');
  const extrude = design.features.find((feature) => feature.kind === 'extrude');
  const depth = extrude?.kind === 'extrude' ? Math.min(60, Math.abs(extrude.depth ?? 10)) : 0;
  const points: Array<[number, number]> = [];
  if (sketch?.kind === 'sketch') {
    for (const entity of sketch.entities) {
      if (entity.type === 'line') points.push([entity.x1, entity.y1], [entity.x2, entity.y2]);
      else if (entity.type === 'circle') {
        for (let i = 0; i < 24; i += 1) {
          const angle = (i / 24) * Math.PI * 2;
          points.push([
            entity.cx + entity.r * Math.cos(angle),
            entity.cy + entity.r * Math.sin(angle),
          ]);
        }
      } else points.push([entity.x1, entity.y1], [entity.xm, entity.ym], [entity.x2, entity.y2]);
    }
  }
  const label = `<text x="60" y="86" text-anchor="middle" font-size="7" fill="#888">${escapeXml(name.slice(0, 24))}</text>`;
  if (points.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#1c1c22"/><rect x="35" y="20" width="50" height="40" fill="none" stroke="#7aa2f7"/>${label}</svg>`;
  }
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const scale = 70 / span;
  const project = (x: number, y: number, z: number): [number, number] => [
    60 + (x - (minX + maxX) / 2) * scale + z * scale * 0.35,
    42 - (y - (minY + maxY) / 2) * scale - z * scale * 0.35,
  ];
  const ring = (z: number) =>
    points
      .map(([x, y]) =>
        project(x, y, z)
          .map((value) => value.toFixed(1))
          .join(','),
      )
      .join(' ');
  const spokes = points
    .filter((_, index) => index % Math.max(1, Math.floor(points.length / 8)) === 0)
    .map(([x, y]) => {
      const [x1, y1] = project(x, y, 0);
      const [x2, y2] = project(x, y, depth);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#7aa2f7" stroke-opacity="0.5"/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#1c1c22"/>${spokes}<polygon points="${ring(0)}" fill="#7aa2f7" fill-opacity="0.15" stroke="#7aa2f7"/><polygon points="${ring(depth)}" fill="#7aa2f7" fill-opacity="0.25" stroke="#bb9af7"/>${label}</svg>`;
}

/* ---------------- autosave / recovery ---------------- */

/** Whether an autosave/recovery snapshot is due. */
export function cadAutosaveDue(
  meta: CadDocumentMeta,
  lastSavedAtMs: number | null,
  nowMs: number,
  dirty: boolean,
): boolean {
  if (!dirty || !meta.autosave.enabled) return false;
  if (lastSavedAtMs === null) return true;
  return nowMs - lastSavedAtMs >= meta.autosave.intervalMinutes * 60_000;
}

/** Whether a recovery snapshot should be offered on open. */
export function cadRecoveryOffer(
  snapshotAt: string | null,
  designUpdatedAt: string,
): { offer: boolean; reason: string } {
  if (!snapshotAt) return { offer: false, reason: 'no recovery snapshot' };
  if (snapshotAt > designUpdatedAt) {
    return { offer: true, reason: 'recovery snapshot is newer than the last save' };
  }
  return { offer: false, reason: 'last save is newer than the recovery snapshot' };
}
