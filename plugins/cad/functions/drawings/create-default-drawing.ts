import type { CadDrawing } from '../../cad-types';

/** A starter drawing: A3 ISO, front/top/right views, overall dims, BOM. */
export function createDefaultDrawing(name = 'Drawing1'): CadDrawing {
  return {
    id: `drawing-${Date.now().toString(36)}`,
    name,
    standard: 'ISO',
    source: 'design',
    sheets: [
      {
        id: 'sheet-1',
        name: 'Sheet1',
        preset: 'A3',
        orientation: 'landscape',
        border: true,
        zones: true,
        revisionTable: true,
        printCalibration: true,
        titleBlock: {
          template: 'iso-standard',
          fields: {
            title: '{name}',
            partNumber: '{partNumber}',
            material: '{material}',
            mass: '{mass}',
            scale: '{scale}',
            standard: '{standard}',
            date: '{date}',
            revision: '{revision}',
          },
        },
      },
    ],
    views: [
      {
        id: 'view-front',
        name: 'Front',
        sheetId: 'sheet-1',
        kind: 'base',
        orientation: 'front',
        position: [130, 170],
        scale: 1,
        style: 'hidden-lines',
        centreMarks: true,
        threadCosmetic: true,
      },
      {
        id: 'view-top',
        name: 'Top',
        sheetId: 'sheet-1',
        kind: 'projected',
        parentViewId: 'view-front',
        projectedDirection: 'down',
        orientation: 'top',
        position: [130, 70],
        scale: 1,
        style: 'hidden-lines',
        centreMarks: true,
        threadCosmetic: true,
      },
      {
        id: 'view-right',
        name: 'Right',
        sheetId: 'sheet-1',
        kind: 'projected',
        parentViewId: 'view-front',
        projectedDirection: 'right',
        orientation: 'right',
        position: [260, 170],
        scale: 1,
        style: 'hidden-lines',
        centreMarks: true,
      },
    ],
    dimensions: [],
    annotations: [],
    tables: {
      bom: { enabled: true, mode: 'parts-only', sort: 'item', position: [300, 250] },
      holeTable: { enabled: true, position: [300, 190] },
      bendTable: { enabled: false, position: [300, 130] },
    },
    revisions: [
      { rev: 'A', date: new Date().toISOString().slice(0, 10), description: 'Initial release' },
    ],
    generalTolerance: 'medium',
  };
}
