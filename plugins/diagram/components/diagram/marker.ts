import type { ArrowKind } from '@dockflow/plugin-diagram/functions/diagram-model';
import { MarkerType } from '@xyflow/react';

type MarkerFn = {
  (arrow: 'arrow' | 'both', stroke?: string): { type: MarkerType; color: string };
  (arrow: ArrowKind, stroke?: string): { type: MarkerType; color: string } | undefined;
};

export const marker: MarkerFn = ((
  arrow: ArrowKind,
  stroke?: string,
): { type: MarkerType; color: string } | undefined => {
  if (arrow === 'none') return undefined;
  return { type: MarkerType.ArrowClosed, color: stroke ?? 'var(--muted-foreground)' };
}) as MarkerFn;
