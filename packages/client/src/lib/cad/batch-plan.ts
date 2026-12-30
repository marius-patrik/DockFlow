import type { CadDesign } from '../cad-types';

/** Batch operations plan: export every configuration, regen CAM. */
export function batchPlan(design: CadDesign, designName: string) {
  const configurations = design.configurations ?? [];
  return {
    configurationExports: (configurations.length
      ? configurations
      : [{ id: 'default', name: 'Default' }]
    ).map((config) => ({
      configurationId: config.id,
      filename: `${designName}-${config.name}.step`.replace(/\s+/g, '-'),
      format: 'STEP' as const,
    })),
    camRegenerations: (design.camSetups ?? []).map((setup) => ({
      setupId: setup.id,
      name: setup.name,
      operations: setup.operations.length,
    })),
    drawingExports: (design.drawings ?? []).map((drawing) => ({
      drawingId: drawing.id,
      name: drawing.name,
      formats: ['PDF', 'DXF', 'SVG'] as const,
    })),
  };
}
