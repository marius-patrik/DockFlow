import type { CadCustomProperty, CadDisplayUnit, CadDocumentMeta } from '../cad-types';
import { defaultCadDocumentMeta } from './default-cad-document-meta';
import { DISPLAY_UNITS, PROPERTY_KINDS } from './documents';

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
