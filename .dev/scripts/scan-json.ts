import { checkJsonText } from './check-json-text';
import type { ArtefactFinding } from './merge-artefacts';

export function scanJson(filePath: string, text: string): ArtefactFinding[] {
  return checkJsonText(filePath, text);
}
