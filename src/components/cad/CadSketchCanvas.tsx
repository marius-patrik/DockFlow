import { Circle, Square, Trash2 } from 'lucide-react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';

import { Button } from '@/components/ui/button';
import { CAD_SKETCH_ENTITY_STROKE_WIDTH_MM } from '@/lib/cad/canvas-stroke-widths';
import { snapSketchPoint } from '@/lib/cad/customisation';
import {
  type CadConstraint,
  type CadFeature,
  type CadPointRef,
  type CadSketchEntity,
  type CadSolveResult,
  constraintEntityIndexes,
} from '@/lib/cad-types';
import { CONSTRAINT_GLYPHS } from '@/panels/CadToolbarContext';

/** Sketch canvas + draft controls, extracted from CadPanel (god-file
 * split, row 28). State stays in CadPanel; this is pure composition. */
export function CadSketchCanvas({
  sketch,
  sketchConstraints,
  selectedEntities,
  setSelectedEntities,
  solveResult,
  draftPoints,
  setDraftPoints,
  cadPrefs,
  dragRef,
  closeDraft,
  addRectangle,
  addCircle,
  applySketch,
  entityPoint,
}: {
  sketch: CadFeature | undefined;
  sketchConstraints: CadConstraint[];
  selectedEntities: number[];
  setSelectedEntities: Dispatch<SetStateAction<number[]>>;
  solveResult: CadSolveResult | null;
  draftPoints: Array<[number, number]>;
  setDraftPoints: Dispatch<SetStateAction<Array<[number, number]>>>;
  cadPrefs: Parameters<typeof snapSketchPoint>[0];
  dragRef: MutableRefObject<CadPointRef | null>;
  closeDraft: () => void;
  addRectangle: () => void;
  addCircle: () => void;
  applySketch: (
    entities: CadSketchEntity[],
    constraints: CadConstraint[],
    drag?: { point: CadPointRef; x: number; y: number },
  ) => Promise<void>;
  entityPoint: (entity: CadSketchEntity, point: CadPointRef['point']) => [number, number];
}) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">
        Sketch (click to add profile points, mm)
      </div>
      <svg
        viewBox="-60 -45 120 90"
        className="w-full cursor-crosshair rounded-md border border-border bg-muted/30"
        role="img"
        aria-label="Sketch canvas"
        onKeyDown={(event) => {
          if (event.key === 'Enter') closeDraft();
        }}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const x = ((event.clientX - rect.left) / rect.width) * 120 - 60;
          const y = -(((event.clientY - rect.top) / rect.height) * 90 - 45);
          setDraftPoints((points) => [
            ...points,
            snapSketchPoint(cadPrefs, [x, y], points[points.length - 1]),
          ]);
        }}
        onPointerUp={(event) => {
          const drag = dragRef.current;
          dragRef.current = null;
          if (!drag || sketch?.kind !== 'sketch') return;
          const rect = event.currentTarget.getBoundingClientRect();
          const x = ((event.clientX - rect.left) / rect.width) * 120 - 60;
          const y = -(((event.clientY - rect.top) / rect.height) * 90 - 45);
          void applySketch(sketch.entities, sketchConstraints, { point: drag, x, y });
        }}
      >
        {sketch?.kind === 'sketch' &&
          sketch.entities.map((entity, index) => {
            const stroke = selectedEntities.includes(index)
              ? 'var(--info)'
              : solveResult?.unconstrainedEntities.includes(index)
                ? 'var(--warning)'
                : solveResult?.status === 'fully-constrained'
                  ? 'var(--success)'
                  : 'currentColor';
            const select = (event: React.MouseEvent) => {
              event.stopPropagation();
              setSelectedEntities((current) =>
                current.includes(index)
                  ? current.filter((i) => i !== index)
                  : [...current.slice(-1), index],
              );
            };
            return (
              <g key={JSON.stringify(entity)}>
                {entity.type === 'circle' ? (
                  // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                  <circle
                    cx={entity.cx}
                    cy={-entity.cy}
                    r={entity.r}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={CAD_SKETCH_ENTITY_STROKE_WIDTH_MM}
                    role="img"
                    tabIndex={-1}
                    aria-label={`Sketch entity ${index + 1}`}
                    onClick={select}
                  />
                ) : entity.type === 'line' ? (
                  // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                  <line
                    x1={entity.x1}
                    y1={-entity.y1}
                    x2={entity.x2}
                    y2={-entity.y2}
                    stroke={stroke}
                    strokeWidth={CAD_SKETCH_ENTITY_STROKE_WIDTH_MM}
                    role="img"
                    tabIndex={-1}
                    aria-label={`Sketch entity ${index + 1}`}
                    onClick={select}
                  />
                ) : (
                  // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                  <path
                    d={`M ${entity.x1} ${-entity.y1} Q ${entity.xm} ${-entity.ym} ${entity.x2} ${-entity.y2}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={CAD_SKETCH_ENTITY_STROKE_WIDTH_MM}
                    role="img"
                    tabIndex={-1}
                    aria-label={`Sketch entity ${index + 1}`}
                    onClick={select}
                  />
                )}
                {(['start', 'end'] as const).map((point) => {
                  const [px, py] = entityPoint(entity, point);
                  return (
                    // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                    <circle
                      key={point}
                      cx={px}
                      cy={-py}
                      r={1.6}
                      fill={stroke}
                      role="img"
                      tabIndex={-1}
                      aria-label={`Drag entity ${index + 1} ${point}`}
                      className="cursor-move"
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        dragRef.current = { entity: index, point };
                      }}
                      onClick={(event) => event.stopPropagation()}
                    />
                  );
                })}
              </g>
            );
          })}
        {sketch?.kind === 'sketch' &&
          sketchConstraints.map((constraint) => {
            const first = constraintEntityIndexes(constraint)[0];
            const entity = first === undefined ? undefined : sketch.entities[first];
            if (!entity) return null;
            const [gx, gy] = entityPoint(entity, 'mid');
            const conflicting = solveResult?.conflictingConstraintIds.includes(constraint.id);
            const redundant = solveResult?.redundantConstraintIds.includes(constraint.id);
            return (
              <text
                key={constraint.id}
                x={gx + 1}
                y={-gy - 1}
                fontSize={4}
                fill={
                  conflicting
                    ? 'var(--destructive)'
                    : redundant
                      ? 'var(--warning)'
                      : 'var(--muted-foreground)'
                }
              >
                {CONSTRAINT_GLYPHS[constraint.kind]}
                {'value' in constraint
                  ? ` ${constraint.driven ? `(${constraint.value.toFixed(1)})` : constraint.value.toFixed(1)}`
                  : ''}
              </text>
            );
          })}
        {draftPoints.map(([x, y]) => (
          <circle key={`draft-${x}-${y}`} cx={x} cy={-y} r={1.4} fill="currentColor" />
        ))}
      </svg>
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="outline" onClick={addRectangle}>
          <Square /> Rectangle
        </Button>
        <Button size="sm" variant="outline" onClick={addCircle}>
          <Circle /> Circle
        </Button>
        <Button size="sm" variant="outline" disabled={draftPoints.length < 3} onClick={closeDraft}>
          Close
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={draftPoints.length === 0}
          onClick={() => setDraftPoints([])}
          aria-label="Clear draft points"
        >
          <Trash2 />
        </Button>
      </div>
    </div>
  );
}
