import { MarkerType } from '@xyflow/react';
import type { ArrowKind } from '@/lib/diagram-model';
export function marker(arrow: ArrowKind, stroke?: string) {
  if (arrow === 'none') return undefined;
  return { type: MarkerType.ArrowClosed, color: stroke ?? 'var(--muted-foreground)' };
}
