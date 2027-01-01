import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { cn } from 'cn';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  type CadConstraint,
  type CadFeature,
  type CadPointRef,
  type CadSketchEntity,
  type CadSolveResult,
  constraintEntityIndexes,
} from '../../functions/cad-types';
import { CONSTRAINT_GLYPHS, parseDimensionInput } from './../CadToolbarContext';

/** Constraint list + dimension editing, extracted from CadPanel
 * (god-file split, row 28). State stays in CadPanel. */
export function CadConstraintList({
  sketch,
  sketchConstraints,
  selectedEntities,
  solveResult,
  applySketch,
}: {
  sketch: CadFeature | undefined;
  sketchConstraints: CadConstraint[];
  selectedEntities: number[];
  solveResult: CadSolveResult | null;
  applySketch: (
    entities: CadSketchEntity[],
    constraints: CadConstraint[],
    drag?: { point: CadPointRef; x: number; y: number },
  ) => Promise<void>;
}) {
  // Per-row lookups go through indexes built once: find/includes over
  // the full constraint set per row is O(constraints²) once
  // auto-dimension/inference have appended thousands of rows.
  const dimensionValueById = new Map(
    (solveResult?.dimensionValues ?? []).map((d) => [d.id, d.value]),
  );
  const conflictingIds = new Set(solveResult?.conflictingConstraintIds ?? []);
  const redundantIds = new Set(solveResult?.redundantConstraintIds ?? []);
  const selected = new Set(selectedEntities);
  const nameIds = (ids: string[]) =>
    ids.length > 20 ? `${ids.slice(0, 20).join(', ')}, … (${ids.length} total)` : ids.join(', ');
  // Bounded rendering: each row carries an input + buttons, and a
  // panel-grown sketch holds thousands of constraints. Render the
  // first page with the total named; expanding is explicit. The
  // constraint set itself is untouched.
  const [showAll, setShowAll] = useState(false);
  const filtered = sketchConstraints.filter(
    (constraint) =>
      selectedEntities.length === 0 ||
      constraintEntityIndexes(constraint).some((i) => selected.has(i)),
  );
  const visible = showAll ? filtered : filtered.slice(0, 200);
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">
        Constraints
        {solveResult
          ? ` — ${solveResult.status}, ${solveResult.dof} DOF`
          : ' — select entities, then Constrain'}
      </div>
      {solveResult && solveResult.redundantConstraintIds.length > 0 && (
        <div className="mb-1 text-xs text-warning">
          Redundant: {nameIds(solveResult.redundantConstraintIds)}
        </div>
      )}
      {solveResult && solveResult.conflictingConstraintIds.length > 0 && (
        <div className="mb-1 text-xs text-destructive">
          Conflicting: {nameIds(solveResult.conflictingConstraintIds)}
        </div>
      )}
      <ul className="space-y-1">
        {visible.map((constraint) => (
          <li
            key={constraint.id}
            className={cn(
              'flex items-center gap-1 rounded-md bg-muted/50 px-2 py-1 text-xs',
              conflictingIds.has(constraint.id) && 'text-destructive',
              redundantIds.has(constraint.id) && 'text-warning',
            )}
          >
            <span className="min-w-0 flex-1 truncate">
              {CONSTRAINT_GLYPHS[constraint.kind]} {constraint.kind}
            </span>
            {'value' in constraint && (
              <>
                <Input
                  className="h-6 w-20 text-xs"
                  aria-label={`${constraint.kind} dimension`}
                  defaultValue={String(dimensionValueById.get(constraint.id) ?? constraint.value)}
                  onBlur={(event) => {
                    const value = parseDimensionInput(event.target.value);
                    if (value === null || sketch?.kind !== 'sketch') return;
                    fireAndForget(
                      'apply cad sketch dimension edit',
                      applySketch(
                        sketch.entities,
                        sketchConstraints.map((c) =>
                          c.id === constraint.id && 'value' in c ? { ...c, value } : c,
                        ),
                      ),
                    );
                  }}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1 text-xs"
                  aria-label="Toggle driven dimension"
                  onClick={() => {
                    if (sketch?.kind !== 'sketch') return;
                    fireAndForget(
                      'apply cad sketch driven toggle',
                      applySketch(
                        sketch.entities,
                        sketchConstraints.map((c) =>
                          c.id === constraint.id && 'value' in c ? { ...c, driven: !c.driven } : c,
                        ),
                      ),
                    );
                  }}
                >
                  {constraint.driven ? '(ref)' : 'drive'}
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1"
              aria-label={`Delete ${constraint.kind} constraint`}
              onClick={() => {
                if (sketch?.kind !== 'sketch') return;
                fireAndForget(
                  'apply cad sketch constraint deletion',
                  applySketch(
                    sketch.entities,
                    sketchConstraints.filter((c) => c.id !== constraint.id),
                  ),
                );
              }}
            >
              <Trash2 className="size-3" />
            </Button>
          </li>
        ))}
      </ul>
      {filtered.length > 200 && (
        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            Showing {visible.length} of {filtered.length} constraints
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? 'Show fewer' : 'Show all'}
          </Button>
        </div>
      )}
    </div>
  );
}
