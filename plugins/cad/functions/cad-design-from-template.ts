import { type CadDesign, defaultCadDesign } from '../cad-types';
import { defaultCadDocumentMeta } from './default-cad-document-meta';
import { CAD_TEMPLATES } from './documents';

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
