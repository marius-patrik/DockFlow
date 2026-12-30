import type { KicadProject } from './project';
import { isRecord } from './project-is-record';

export function parseProject(text: string, fallbackName = 'untitled'): KicadProject {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error('Invalid .kicad_pro: expected a JSON object');
  const meta = isRecord(parsed.meta) ? parsed.meta : {};
  const filename = typeof meta.filename === 'string' ? meta.filename : `${fallbackName}.kicad_pro`;
  return { name: filename.replace(/\.kicad_pro$/i, ''), raw: parsed };
}
