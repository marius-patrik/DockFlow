import type { KicadProject } from './project';
import { section } from './project-section';

export function serializeProject(project: KicadProject): string {
  const meta = section(project.raw, 'meta');
  meta.filename = `${project.name}.kicad_pro`;
  if (typeof meta.version !== 'number') meta.version = 3;
  return `${JSON.stringify(project.raw, null, 2)}\n`;
}
