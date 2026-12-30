import {
  defaultSplineHandles,
  dragSplineHandle,
  type SplineFitPoint,
  sampleSplineWithHandles,
  setSplineHandleMode,
  splineHandleGeometry,
} from '@dockflow/plugin-cad/functions/spline-handles';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Spline tangent handles (Fusion parity §3): magnitude/direction drag
 * resolution, coupling modes and handled sampling over the pure
 * engine in lib/cad/spline-handles. Auto-MCP
 * (dockflow_cad_splineHandles_*). Canvas drag wiring remains panel
 * work.
 */

const vec2 = z.tuple([num, num]);

const fitPointInput = z.object({
  point: vec2,
  handleIn: vec2.nullable().optional(),
  handleOut: vec2.nullable().optional(),
  mode: z.enum(['symmetric', 'smooth', 'broken']).optional(),
});

const pointsInput = z.array(fitPointInput).min(2).max(10000);

export const cadSplineHandlesRouter = t.router({
  defaults: protectedProcedure
    .input(z.object({ points: z.array(vec2).min(2).max(10000) }))
    .mutation(({ input }) => defaultSplineHandles(input.points)),
  drag: protectedProcedure
    .input(
      z.object({
        points: pointsInput,
        index: z.number().int().min(0).max(10000),
        side: z.enum(['in', 'out']),
        dragTo: vec2,
        lockDirection: z.boolean().optional(),
        lockMagnitude: z.boolean().optional(),
        snapAngleDeg: num.positive().max(180).optional(),
      }),
    )
    .mutation(({ input }) =>
      dragSplineHandle(input.points as SplineFitPoint[], input.index, input.side, input.dragTo, {
        lockDirection: input.lockDirection,
        lockMagnitude: input.lockMagnitude,
        snapAngleDeg: input.snapAngleDeg,
      }),
    ),
  setMode: protectedProcedure
    .input(
      z.object({
        points: pointsInput,
        index: z.number().int().min(0).max(10000),
        mode: z.enum(['symmetric', 'smooth', 'broken']),
      }),
    )
    .mutation(({ input }) =>
      setSplineHandleMode(input.points as SplineFitPoint[], input.index, input.mode),
    ),
  sample: protectedProcedure
    .input(
      z.object({
        points: pointsInput,
        segmentsPerSpan: z.number().int().min(1).max(1000).optional(),
      }),
    )
    .mutation(({ input }) => {
      const points = input.points as SplineFitPoint[];
      return {
        ...sampleSplineWithHandles(points, input.segmentsPerSpan),
        geometry: splineHandleGeometry(points),
      };
    }),
});
