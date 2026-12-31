import type { DiagramItem } from './diagram-item';
import { BLANK_DIAGRAM_CODE } from './diagram-storage';

export function isUntouchedBlank(item: DiagramItem): boolean {
  return (
    item.serverId === null && item.name === 'Untitled diagram' && item.code === BLANK_DIAGRAM_CODE
  );
}
