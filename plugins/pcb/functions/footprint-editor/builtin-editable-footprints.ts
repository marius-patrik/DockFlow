import type { EditableFootprint } from './footprint-editor-types';
import { wizardFootprint } from './wizard-footprint';

export function builtinEditableFootprints(): EditableFootprint[] {
  return [
    wizardFootprint({ kind: 'chip', name: 'R_0603_1608Metric', library: 'Resistor_SMD' }),
    wizardFootprint({
      kind: 'chip',
      name: 'C_0805_2012Metric',
      library: 'Capacitor_SMD',
      bodyLength: 2,
      bodyWidth: 1.25,
      padLength: 1,
      pitch: 1,
    }),
    wizardFootprint({
      kind: 'soic',
      name: 'SOIC-8_3.9x4.9mm_P1.27mm',
      library: 'Package_SO',
      pinCount: 8,
    }),
    wizardFootprint({
      kind: 'qfp',
      name: 'LQFP-32_7x7mm_P0.8mm',
      library: 'Package_QFP',
      pinCount: 32,
      pitch: 0.8,
    }),
    wizardFootprint({
      kind: 'qfn',
      name: 'QFN-32_5x5mm_P0.5mm_EP3.1x3.1mm',
      library: 'Package_DFN_QFN',
      pinCount: 32,
      bodyWidth: 5,
      exposedPad: 3.1,
    }),
    wizardFootprint({
      kind: 'bga',
      name: 'BGA-64_8x8mm_P0.8mm',
      library: 'Package_BGA',
      rows: 8,
      cols: 8,
    }),
    wizardFootprint({ kind: 'dip', name: 'DIP-8_W7.62mm', library: 'Package_DIP', pinCount: 8 }),
    wizardFootprint({
      kind: 'header',
      name: 'PinHeader_1x08_P2.54mm_Vertical',
      library: 'Connector_PinHeader_2.54mm',
      pinCount: 8,
    }),
  ].map((footprint) => ({
    ...footprint,
    models: [
      { path: `\${KICAD9_3DMODEL_DIR}/${footprint.library}.3dshapes/${footprint.name}.step` },
    ],
  }));
}
