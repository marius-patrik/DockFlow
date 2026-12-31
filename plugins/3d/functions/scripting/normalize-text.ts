import type { BlenderScriptText } from '../scene-types';
import { str } from './str';

export function normalizeText(raw: Partial<BlenderScriptText>, index: number): BlenderScriptText {
  return {
    id: str(raw.id) || `text-${index + 1}`,
    name: str(raw.name) || `Text.${String(index + 1).padStart(3, '0')}`,
    source: typeof raw.source === 'string' ? raw.source.slice(0, 200000) : '',
    autoRun: raw.autoRun === true,
    trusted: raw.trusted === true,
    registered: raw.registered === true,
  };
}
