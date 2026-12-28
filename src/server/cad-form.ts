import { z } from 'zod';
import {
  analyzeForm,
  formCatalogue,
  formPrimitiveNet,
  interpolateForm,
  resolveForm,
} from '../lib/cad/form';
import type { CadFormFeature } from '../lib/cad-types';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Form / T-spline sculpting procedures (Fusion parity §6, slice 33;
 * contract .agents/notes/plans/cad-form-sculpting.md): catalogue,
 * feature resolution, primitive nets, analysis, smooth interpolation.
 * Auto-MCP (dockflow_cad_form_*).
 */

const vec3 = z.tuple([num, num, num]);
const primitive = z.enum(['box', 'cylinder', 'sphere', 'torus', 'quadball', 'plane', 'pipe']);
const segments = z.tuple([num, num]).optional();

export const cadFormRouter = t.router({
  catalogue: protectedProcedure.query(() => formCatalogue()),
  resolve: protectedProcedure
    .input(z.object({ feature: z.record(z.string(), z.unknown()) }))
    .query(({ input }) => resolveForm(input.feature as Partial<CadFormFeature>)),
  primitive: protectedProcedure
    .input(z.object({ primitive, size: vec3, segments, origin: vec3.optional() }))
    .query(({ input }) =>
      formPrimitiveNet(input.primitive, input.size, input.segments, input.origin),
    ),
  analyze: protectedProcedure
    .input(
      z.object({
        vertices: z.array(vec3).max(8192),
        faces: z.array(z.array(num).min(3).max(64)).max(8192),
        creases: z.array(z.string().max(32)).max(8192).optional(),
      }),
    )
    .query(({ input }) =>
      analyzeForm({
        vertices: input.vertices,
        faces: input.faces,
        creases: input.creases ?? [],
      }),
    ),
  interpolate: protectedProcedure
    .input(
      z.object({
        feature: z.record(z.string(), z.unknown()),
        levels: num.optional(),
      }),
    )
    .query(({ input }) => {
      const resolved = resolveForm(input.feature as Partial<CadFormFeature>);
      return interpolateForm(resolved.net, input.levels ?? 1);
    }),
});
