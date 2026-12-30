import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { VisualModel } from '@dockflow/plugin-diagram/functions/diagram-model';
import { dashArray } from './dash-array';
import type { DEdge } from './diagram-types';
import { marker } from './marker';
export function toRfEdges(model: VisualModel, selectedIds = new Set<string>()): DEdge[] {
  return model.edges.map((edge) =>
    omitUndefined({
      id: edge.id,
      type: 'diagram' as const,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
      targetHandle: edge.targetHandle ?? null,
      selected: selectedIds.has(edge.id),
      reconnectable: true,
      interactionWidth: 24,
      markerStart: edge.arrow === 'both' ? marker('arrow', edge.stroke) : undefined,
      markerEnd: marker(edge.arrow, edge.stroke),
      style: {
        stroke: edge.stroke ?? 'var(--muted-foreground)',
        strokeWidth: edge.strokeWidth ?? 1.5,
        strokeDasharray: dashArray(edge.line),
      },
      data: {
        label: edge.label,
        line: edge.line,
        arrow: edge.arrow,
        routing: edge.routing,
        stroke: edge.stroke,
        strokeWidth: edge.strokeWidth,
      },
    }),
  );
}
