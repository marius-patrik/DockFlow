import type { CadCustomProperty, CadDisplayUnit, CadDocumentMeta } from '../cad-types';

export const CAD_RECOVERY_PREFIX = '__recovery__:';

export const DISPLAY_UNITS: CadDisplayUnit[] = ['mm', 'cm', 'm', 'in', 'ft'];

export const PROPERTY_KINDS: CadCustomProperty['kind'][] = ['text', 'number', 'date', 'yes-no'];

export const MM_PER_UNIT: Record<CadDisplayUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
};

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
