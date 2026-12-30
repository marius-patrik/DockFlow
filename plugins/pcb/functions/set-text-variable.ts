import type { KicadProject } from './project';
import { section } from './project-section';

export function setTextVariable(project: KicadProject, name: string, value: string): KicadProject {
  section(project.raw, 'text_variables')[name] = value;
  return project;
}
