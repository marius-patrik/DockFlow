import type { ProjectSettings } from './project-settings';

export function validateProjectSettings(settings: ProjectSettings): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  for (const cls of settings.netClasses) {
    if (!cls.name.trim()) problems.push('Net class name is empty');
    if (names.has(cls.name.toLowerCase())) problems.push(`Duplicate net class "${cls.name}"`);
    names.add(cls.name.toLowerCase());
    if (cls.viaDrill >= cls.viaDiameter) {
      problems.push(`Net class "${cls.name}": via drill must be smaller than via diameter`);
    }
    if (cls.clearance < settings.constraints.minClearance) {
      problems.push(
        `Net class "${cls.name}" clearance ${cls.clearance} is below board minimum ${settings.constraints.minClearance}`,
      );
    }
    if (cls.trackWidth < settings.constraints.minTrackWidth) {
      problems.push(
        `Net class "${cls.name}" track width ${cls.trackWidth} is below board minimum ${settings.constraints.minTrackWidth}`,
      );
    }
  }
  if (!names.has('default')) problems.push('Default net class is missing');
  const setupNames = new Set<string>();
  for (const setup of settings.simulationSetups) {
    if (!setup.name.trim()) problems.push('Simulation setup name is empty');
    if (setupNames.has(setup.name)) {
      problems.push(`Duplicate simulation setup "${setup.name}"`);
    }
    setupNames.add(setup.name);
  }
  if (settings.constraints.minViaDrill >= settings.constraints.minViaDiameter) {
    problems.push('Minimum via drill must be smaller than minimum via diameter');
  }
  return problems;
}
