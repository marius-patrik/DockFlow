import type { DiagramItem } from './diagram-item';
import { BLANK_DIAGRAM_CODE } from './diagram-storage';
import { newDiagramKey } from './new-diagram-key';

export function blankDiagram(): DiagramItem {
  return {
    key: newDiagramKey(),
    serverId: null,
    name: 'Untitled diagram',
    code: BLANK_DIAGRAM_CODE,
    updatedAt: new Date().toISOString(),
  };
}
