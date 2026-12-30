import { type BoardDesignSetup, TECHNICAL_LAYERS } from './board-setup';

export function validateBoardDesignSetup(setup: BoardDesignSetup): string[] {
  const problems: string[] = [];
  if (setup.copperLayers < 1 || setup.copperLayers > 32)
    problems.push('Copper layer count must be 1–32');
  const stackCopper = setup.stackup.entries.filter((entry) => entry.kind === 'copper').length;
  if (stackCopper !== setup.copperLayers)
    problems.push(`Stackup has ${stackCopper} copper entries for ${setup.copperLayers} layers`);
  for (const entry of setup.stackup.entries)
    if (!(entry.thicknessMm > 0))
      problems.push(`Stackup entry ${entry.name} thickness must be > 0`);
  const names = new Set<string>();
  for (const netClass of setup.netClasses) {
    if (names.has(netClass.name)) problems.push(`Duplicate net class ${netClass.name}`);
    names.add(netClass.name);
    if (netClass.viaDrill >= netClass.viaDiameter)
      problems.push(`Net class ${netClass.name} via drill must be smaller than via diameter`);
    if (netClass.clearance < setup.constraints.minClearance)
      problems.push(
        `Net class ${netClass.name} clearance ${netClass.clearance}mm below global minimum ${setup.constraints.minClearance}mm`,
      );
  }
  if (!names.has('Default')) problems.push('A Default net class is required');
  for (const layer of setup.disabledTechnicalLayers)
    if (!TECHNICAL_LAYERS.includes(layer)) problems.push(`Unknown technical layer ${layer}`);
  return problems;
}
