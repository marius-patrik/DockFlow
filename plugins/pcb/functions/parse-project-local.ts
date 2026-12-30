import type { ProjectLocalSettings } from './project';
import { isRecord } from './project-is-record';

export function parseProjectLocal(text: string): ProjectLocalSettings {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error('Invalid .kicad_prl: expected a JSON object');
  return { raw: parsed };
}
