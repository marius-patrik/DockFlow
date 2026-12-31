import type { ProjectLocalSettings } from './project';

export function serializeProjectLocal(local: ProjectLocalSettings): string {
  return `${JSON.stringify(local.raw, null, 2)}\n`;
}
