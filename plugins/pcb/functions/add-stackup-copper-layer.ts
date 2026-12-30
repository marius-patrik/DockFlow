import type { BoardDesignSetup } from './board-setup';

/** Insert dielectric+copper before the bottom mask; copper count +1. */
export function addStackupCopperLayer(setup: BoardDesignSetup): BoardDesignSetup {
  if (setup.copperLayers >= 32) throw new Error('Copper layer count is already 32');
  const entries = [...setup.stackup.entries];
  const insertAt = Math.max(0, entries.length - 1);
  entries.splice(
    insertAt,
    0,
    {
      kind: 'dielectric',
      name: 'Prepreg',
      material: 'FR4',
      thicknessMm: 0.2,
      epsilonR: 4.5,
      lossTangent: 0.02,
    },
    {
      kind: 'copper',
      name: `In${setup.copperLayers - 1}.Cu`,
      material: 'Copper',
      thicknessMm: 0.035,
    },
  );
  return { ...setup, copperLayers: setup.copperLayers + 1, stackup: { ...setup.stackup, entries } };
}
