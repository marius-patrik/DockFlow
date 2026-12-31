import type { KicadProject } from './project';
import { section } from './project-section';

export function textVariables(project: KicadProject): Record<string, string> {
  const vars = section(project.raw, 'text_variables');
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) {
    if (typeof value === 'string') out[key] = value;
  }
  return out;
}
