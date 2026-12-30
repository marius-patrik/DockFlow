import type { ArrowKind } from '@dockflow/plugin-diagram/functions/diagram-model';
import { MarkerType } from '@xyflow/react';

export function marker(
  arrow: 'arrow' | 'both',
  stroke?: string,
): { type: MarkerType; color: string };
export function marker(
  arrow: ArrowKind,
  stroke?: string,
): { type: MarkerType; color: string } | undefined;
export function marker(arrow: ArrowKind, stroke?: string) {
  if (arrow === 'none') return undefined;
  return { type: MarkerType.ArrowClosed, color: stroke ?? 'var(--muted-foreground)' };
}
