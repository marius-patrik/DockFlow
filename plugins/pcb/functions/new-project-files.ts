import { defaultProject } from './default-project';
import { defaultProjectLocal } from './default-project-local';
import { serializeProject } from './serialize-project';
import { serializeProjectLocal } from './serialize-project-local';

/** Files a new project starts with: pro + prl + empty sch/pcb placeholders filled by caller. */
export function newProjectFiles(name: string): Array<{ path: string; text: string }> {
  const project = defaultProject(name);
  return [
    { path: `${project.name}.kicad_pro`, text: serializeProject(project) },
    { path: `${project.name}.kicad_prl`, text: serializeProjectLocal(defaultProjectLocal()) },
  ];
}
