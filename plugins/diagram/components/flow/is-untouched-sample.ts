import { DEFAULT_DIAGRAM_CODE, DEFAULT_DIAGRAM_NAME } from '@/lib/mermaid-lang';
import type { DiagramItem } from './diagram-item';

export function isUntouchedSample(item: DiagramItem): boolean {
  return item.name === DEFAULT_DIAGRAM_NAME && item.code === DEFAULT_DIAGRAM_CODE;
}
