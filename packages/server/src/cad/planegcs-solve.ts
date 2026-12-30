import type {
  CadConstraint,
  CadSketchEntity,
  CadSolveResult,
} from '@dockflow/plugin-cad/functions/cad-types';
import { planegcsPrimitives } from '@dockflow/plugin-cad/functions/planegcs-primitives';
import { solveSketch } from '@dockflow/plugin-cad/functions/solve-sketch';
import { DebugMode, make_gcs_wrapper } from '@salusoft89/planegcs';

/**
 * planegcs (FreeCAD PlaneGCS WASM) sketch solve, server-side.
 * Falls back whole-solve to the custom LM solver when a constraint has
 * no faithful planegcs mapping or the WASM solve fails — never partial.
 * Conflicting/redundant diagnostics come from planegcs when it reports
 * them; DOF and the fallback diagnostics come from LM on the solved pose.
 */
export async function solveSketchPlanegcs(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
  drag?: {
    point: { entity: number; point: 'start' | 'end' | 'mid' | 'center' };
    x: number;
    y: number;
  },
): Promise<CadSolveResult> {
  const mapping = planegcsPrimitives(entities, constraints);
  if (mapping.unsupportedConstraintIds.length > 0 || drag) {
    return solveSketch(entities, constraints, drag);
  }
  try {
    const wrapper = await make_gcs_wrapper();
    wrapper.debug_mode = DebugMode.NoDebug;
    wrapper.push_primitives_and_params(mapping.primitives as never);
    const status = wrapper.solve();
    wrapper.apply_solution();
    const solved = wrapper.sketch_index.get_primitives() as unknown as Array<
      Record<string, unknown>
    >;
    const byId = new Map(solved.map((p) => [String(p.id), p]));
    const num = (id: string, key: string, fallback: number) => {
      const value = byId.get(id)?.[key];
      return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    };
    const out: CadSketchEntity[] = entities.map((entity, i) => {
      const pts = mapping.points[i];
      if (!pts) return entity;
      if (entity.type === 'line')
        return {
          ...entity,
          x1: num(pts.start, 'x', entity.x1),
          y1: num(pts.start, 'y', entity.y1),
          x2: num(pts.end, 'x', entity.x2),
          y2: num(pts.end, 'y', entity.y2),
        };
      if (entity.type === 'circle')
        return {
          ...entity,
          cx: num(pts.center, 'x', entity.cx),
          cy: num(pts.center, 'y', entity.cy),
          r: Math.abs(num(mapping.geometries[i] ?? '', 'radius', entity.r)),
        };
      const cx = num(pts.center, 'x', entity.xm);
      const cy = num(pts.center, 'y', entity.ym);
      const r = Math.abs(num(mapping.geometries[i] ?? '', 'radius', 0));
      const midAngle =
        (Math.atan2(entity.y1 - cy, entity.x1 - cx) + Math.atan2(entity.y2 - cy, entity.x2 - cx)) /
        2;
      return {
        ...entity,
        x1: num(pts.start, 'x', entity.x1),
        y1: num(pts.start, 'y', entity.y1),
        xm: cx + r * Math.cos(midAngle),
        ym: cy + r * Math.sin(midAngle),
        x2: num(pts.end, 'x', entity.x2),
        y2: num(pts.end, 'y', entity.y2),
      };
    });
    const conflicting = wrapper.get_gcs_conflicting_constraints();
    const redundant = wrapper.get_gcs_redundant_constraints();
    wrapper.destroy_gcs_module();
    const diagnostics = solveSketch(out, constraints);
    return {
      ...diagnostics,
      entities: out,
      solved: String(status) !== 'Failed' && diagnostics.solved,
      conflictingConstraintIds: conflicting.length
        ? conflicting.map((id: string) => id.replace(/^c-/, ''))
        : diagnostics.conflictingConstraintIds,
      redundantConstraintIds: redundant.length
        ? redundant.map((id: string) => id.replace(/^c-/, ''))
        : diagnostics.redundantConstraintIds,
    };
  } catch {
    return solveSketch(entities, constraints, drag);
  }
}
