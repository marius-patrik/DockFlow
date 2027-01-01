import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import { Circle, Square, Trash2 } from 'lucide-react';
import { type Dispatch, type MutableRefObject, type SetStateAction, useRef } from 'react';
import {
  type CadConstraint,
  type CadFeature,
  type CadPointRef,
  type CadSketchEntity,
  type CadSolveResult,
  constraintEntityIndexes,
} from '../../functions/cad-types';
import { CAD_SKETCH_ENTITY_STROKE_WIDTH_MM } from '../../functions/canvas-stroke-widths';
import { snapSketchPoint } from '../../functions/customisation';
import { occurrenceKeys } from '../../functions/occurrence-keys';
import { CONSTRAINT_GLYPHS } from './../CadToolbarContext';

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
  // Set when a handle drag starts so the click that follows pointer-up
  // does not also add a draft point at the release position.
  const suppressClickRef = useRef(false);

  // Coincident entities (identical geometry) are legitimate, so the
  // key is entity identity + occurrence, never geometry alone.
  const entityKeys =
    sketch?.kind === 'sketch'
      ? occurrenceKeys(sketch.entities, (entity) => JSON.stringify(entity))
      : [];
  const draftPointKeys = occurrenceKeys(draftPoints, ([x, y]) => `draft-${x}-${y}`);
  // Set lookups: per-entity includes() over thousands of panel-grown
  // entities/constraints is O(n^2) on every render.
  const selectedSet = new Set(selectedEntities);
  const unconstrainedSet = new Set(solveResult?.unconstrainedEntities ?? []);
  const conflictingSet = new Set(solveResult?.conflictingConstraintIds ?? []);
  const redundantSet = new Set(solveResult?.redundantConstraintIds ?? []);

  const toSketchCoords = (event: React.MouseEvent<SVGSVGElement>): [number, number] => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) / rect.width) * 120 - 60,
      -(((event.clientY - rect.top) / rect.height) * 90 - 45),
    ];
  };

  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">
        Sketch (click to add profile points, mm)
      </div>
      <svg
        viewBox="-60 -45 120 90"
        className="w-full cursor-crosshair rounded-md border border-border bg-muted/30"
        aria-label="Sketch canvas"
        onKeyDown={(event) => {
          if (event.key === 'Enter') closeDraft();
        }}
        onClick={(event) => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          const [x, y] = toSketchCoords(event);
          setDraftPoints((points) => [
            ...points,
            snapSketchPoint(cadPrefs, [x, y], points[points.length - 1]),
          ]);
        }}
        onPointerDown={(event) => {
          // Drag handles are visual only; hit-test their points here so
          // the shapes themselves carry no pointer handlers.
          if (sketch?.kind !== 'sketch') return;
          const [x, y] = toSketchCoords(event);
          for (const [index, entity] of sketch.entities.entries()) {
            for (const point of ['start', 'end'] as const) {
              const [px, py] = entityPoint(entity, point);
              if (Math.hypot(px - x, py - y) <= 3) {
                dragRef.current = { entity: index, point };
                suppressClickRef.current = true;
                return;
              }
            }
          }
        }}
        onPointerUp={(event) => {
          const drag = dragRef.current;
          dragRef.current = null;
          if (!drag || sketch?.kind !== 'sketch') return;
          const [x, y] = toSketchCoords(event);
          // The click after pointer-up consumes the suppression; clear
          // it on a timeout too in case no click reaches the canvas.
          setTimeout(() => {
            suppressClickRef.current = false;
          }, 0);
          fireAndForget(
            'apply cad sketch drag',
            applySketch(sketch.entities, sketchConstraints, { point: drag, x, y }),
          );
        }}
      >
        <title>Sketch canvas</title>
        {sketch?.kind === 'sketch' &&
          sketch.entities.map((entity, index) => {
            const selected = selectedSet.has(index);
            const stroke = selected
              ? 'var(--info)'
              : unconstrainedSet.has(index)
                ? 'var(--warning)'
                : solveResult?.status === 'fully-constrained'
                  ? 'var(--success)'
                  : 'currentColor';
            const toggleSelected = () =>
              setSelectedEntities((current) =>
                current.includes(index)
                  ? current.filter((i) => i !== index)
                  : [...current.slice(-1), index],
              );
            // Entities are toggle switches: click or Enter/Space selects,
            // arrow keys move the start point (Shift+arrows the end
            // point) by 1 mm — the keyboard path for handle dragging.
            const entityProps = {
              role: 'switch' as const,
              'aria-checked': selected,
              'aria-label':
                `Sketch entity ${index + 1}. Enter selects, arrow keys move ` +
                'the start point, Shift and arrow keys move the end point.',
              tabIndex: 0,
              className: 'cursor-pointer outline-none focus-visible:stroke-(--ring)',
              onClick: (event: React.MouseEvent) => {
                event.stopPropagation();
                toggleSelected();
              },
              onKeyDown: (event: React.KeyboardEvent) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  event.stopPropagation();
                  toggleSelected();
                  return;
                }
                const delta: [number, number] | undefined =
                  event.key === 'ArrowLeft'
                    ? [-1, 0]
                    : event.key === 'ArrowRight'
                      ? [1, 0]
                      : event.key === 'ArrowUp'
                        ? [0, 1]
                        : event.key === 'ArrowDown'
                          ? [0, -1]
                          : undefined;
                if (!delta || sketch?.kind !== 'sketch') return;
                event.preventDefault();
                event.stopPropagation();
                const point = event.shiftKey ? 'end' : 'start';
                const [px, py] = entityPoint(entity, point);
                fireAndForget(
                  'apply cad sketch keyboard move',
                  applySketch(sketch.entities, sketchConstraints, {
                    point: { entity: index, point },
                    x: px + delta[0],
                    y: py + delta[1],
                  }),
                );
              },
            };
            return (
              <g key={entityKeys[index]}>
                {entity.type === 'circle' ? (
                  <circle
                    cx={entity.cx}
                    cy={-entity.cy}
                    r={entity.r}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={CAD_SKETCH_ENTITY_STROKE_WIDTH_MM}
                    {...entityProps}
                  />
                ) : entity.type === 'line' ? (
                  <line
                    x1={entity.x1}
                    y1={-entity.y1}
                    x2={entity.x2}
                    y2={-entity.y2}
                    stroke={stroke}
                    strokeWidth={CAD_SKETCH_ENTITY_STROKE_WIDTH_MM}
                    {...entityProps}
                  />
                ) : (
                  <path
                    d={`M ${entity.x1} ${-entity.y1} Q ${entity.xm} ${-entity.ym} ${entity.x2} ${-entity.y2}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={CAD_SKETCH_ENTITY_STROKE_WIDTH_MM}
                    {...entityProps}
                  />
                )}
                {(['start', 'end'] as const).map((point) => {
                  const [px, py] = entityPoint(entity, point);
                  return (
                    <circle
                      key={point}
                      cx={px}
                      cy={-py}
                      r={1.6}
                      fill={stroke}
                      className="cursor-move"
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
            const conflicting = conflictingSet.has(constraint.id);
            const redundant = redundantSet.has(constraint.id);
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
        {draftPoints.map(([x, y], index) => (
          <circle key={draftPointKeys[index]} cx={x} cy={-y} r={1.4} fill="currentColor" />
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
