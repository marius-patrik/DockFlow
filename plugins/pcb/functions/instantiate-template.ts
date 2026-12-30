import { serializeBoard } from './board';
import { defaultProject } from './default-project';
import { defaultProjectLocal } from './default-project-local';
import type { ProjectFileText, ProjectTemplate } from './project-templates';
import { emptySchematic, serializeSchematic } from './schematic';
import { serializeProject } from './serialize-project';
import { serializeProjectLocal } from './serialize-project-local';
import { setTextVariable } from './set-text-variable';
import { substituteTextVariables } from './substitute-text-variables';
import { templateBoard } from './template-board';

/**
 * Instantiate a template: variables merge over template defaults,
 * `${PROJECT}` resolves to the project name, and every emitted file has
 * its variables substituted.
 */
export function instantiateTemplate(
  template: ProjectTemplate,
  name: string,
  variables: Record<string, string> = {},
): ProjectFileText[] {
  const project = defaultProject(name);
  const vars: Record<string, string> = {
    ...template.variables,
    ...variables,
    PROJECT: project.name,
  };
  for (const [key, value] of Object.entries(vars)) {
    if (key !== 'PROJECT') setTextVariable(project, key, substituteTextVariables(value, vars));
  }
  const netSettings = project.raw.net_settings as
    | { classes?: Array<Record<string, unknown>> }
    | undefined;
  const defaultClass = netSettings?.classes?.[0];
  if (defaultClass) {
    defaultClass.clearance = template.board.clearanceMm;
    defaultClass.track_width = template.board.trackWidthMm;
    defaultClass.via_diameter = template.board.viaSizeMm;
    defaultClass.via_drill = template.board.viaDrillMm;
  }
  return [
    { path: `${project.name}.kicad_pro`, text: serializeProject(project) },
    { path: `${project.name}.kicad_prl`, text: serializeProjectLocal(defaultProjectLocal()) },
    { path: `${project.name}.kicad_sch`, text: serializeSchematic(emptySchematic()) },
    { path: `${project.name}.kicad_pcb`, text: serializeBoard(templateBoard(template)) },
    { path: 'README.md', text: substituteTextVariables(template.readme, vars) },
  ];
}
