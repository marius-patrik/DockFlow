import type { NewProjectPlan, NewProjectSpec } from './project-lifecycle';
import { joinPath } from './project-lifecycle-join-path';
import { BUILTIN_TEMPLATES } from './project-templates';
import { sanitizeProjectName } from './sanitize-project-name';

/** New-project wizard: validate name/location/template, plan the files. */
export function planNewProject(spec: NewProjectSpec): NewProjectPlan {
  const errors: string[] = [];
  const name = sanitizeProjectName(spec.name);
  if (!spec.name.trim()) errors.push('Project name is required');
  const location = spec.location.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  if (location.startsWith('/') || location.split('/').includes('..')) {
    errors.push('Location must be a workspace-relative path');
  }
  const templateId = spec.templateId?.trim() ? spec.templateId.trim() : null;
  if (templateId && !BUILTIN_TEMPLATES.some((template) => template.id === templateId)) {
    errors.push(`Unknown template: ${templateId}`);
  }
  const directory = joinPath(location, name);
  const files = [
    `${directory}/${name}.kicad_pro`,
    `${directory}/${name}.kicad_prl`,
    `${directory}/${name}.kicad_sch`,
    `${directory}/${name}.kicad_pcb`,
    `${directory}/sym-lib-table`,
    `${directory}/fp-lib-table`,
  ];
  const existing = new Set((spec.existingPaths ?? []).map((path) => path.replace(/\\/g, '/')));
  for (const file of files) {
    if (existing.has(file)) errors.push(`Already exists: ${file}`);
  }
  return { ok: errors.length === 0, errors, name, directory, templateId, files };
}
