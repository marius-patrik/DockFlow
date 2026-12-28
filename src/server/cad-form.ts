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
  bridgeForm,
  clearFormSymmetry,
  editForm,
  expandFormSymmetry,
  fillFormHole,
  formBrowser,
  formFromFaceGrid,
  formPrimitive,
  insertFormEdge,
  insertFormPoint,
  mergeFormEdges,
  normalizeFormBody,
  pullForm,
  setFormCrease,
  subdivideForm,
  thickenForm,
  validateForm,
  weldFormVertices,
 * contract docs/plans/cad-form.md): catalogue, primitives, edit-form
 * transforms, topology operations, symmetry, thicken/pull,
 * interpolation, B-rep face conversion, validation, browser.
const bodyInput = z.object({
  vertices: z.array(vec3).max(20000),
  faces: z.array(z.array(z.number().int().min(0).max(20000)).min(3).max(64)).max(20000),
  creases: z
    .array(z.tuple([z.number().int().min(0), z.number().int().min(0)]))
    .max(20000)
    .optional(),
  symmetry: z
    .union([
      z.object({ kind: z.literal('mirror'), plane: z.enum(['XY', 'XZ', 'YZ']) }),
      z.object({ kind: z.literal('circular'), axis: z.enum(['x', 'y', 'z']), count: num }),
    ])
    .nullable()
    .optional(),
  displayMode: z.enum(['smooth', 'box', 'smoothBox']).optional(),
const body = (input: z.infer<typeof bodyInput>) => normalizeFormBody(input).body;
const index = z.number().int().min(0).max(20000);
        kind: z.enum(['box', 'cylinder', 'sphere', 'torus', 'quadball', 'plane', 'pipe']),
        size: num.optional(),
        segments: num.optional(),
    .query(({ input }) => formPrimitive(input.kind, input.size, input.segments)),
    .query(({ input }) => resolveForm(input.feature)),
  edit: protectedProcedure
        body: bodyInput,
        mode: z.enum(['face', 'edge', 'vertex']).optional(),
        ids: z.array(index).max(4096).optional(),
        translate: vec3.optional(),
        rotateDeg: num.optional(),
        axis: z.enum(['x', 'y', 'z']).optional(),
        scaleFactor: num.optional(),
        falloffMm: num.optional(),
    .query(({ input }) => editForm(body(input.body), input)),
  topology: protectedProcedure
        body: bodyInput,
        operation: z.enum([
          'insertEdge',
          'insertPoint',
          'subdivide',
          'bridge',
          'fillHole',
          'crease',
          'uncrease',
          'weld',
          'mergeEdges',
          'clearSymmetry',
          'expandSymmetry',
        ]),
        a: index.optional(),
        b: index.optional(),
      const net = body(input.body);
      const a = input.a ?? 0;
      const b = input.b ?? 1;
      switch (input.operation) {
        case 'insertEdge':
          return insertFormEdge(net, a);
        case 'insertPoint':
          return insertFormPoint(net, a);
        case 'subdivide':
          return { body: subdivideForm(net, input.levels ?? 1), warnings: [] as string[] };
        case 'bridge':
          return bridgeForm(net, a, b);
        case 'fillHole':
          return fillFormHole(net);
        case 'crease':
          return setFormCrease(net, a, true);
        case 'uncrease':
          return setFormCrease(net, a, false);
        case 'weld':
          return weldFormVertices(net, a, b);
        case 'mergeEdges':
          return mergeFormEdges(net, a, b);
        case 'clearSymmetry':
          return { body: clearFormSymmetry(net), warnings: [] as string[] };
        case 'expandSymmetry':
          return { body: expandFormSymmetry(net), warnings: [] as string[] };
      }
  thicken: protectedProcedure
        body: bodyInput,
        thickness: num,
        direction: z.enum(['inside', 'outside', 'both']).optional(),
    .query(({ input }) => thickenForm(body(input.body), input.thickness, input.direction)),
  pull: protectedProcedure
        body: bodyInput,
        referencePoints: z.array(vec3).max(4096),
        strength: num.optional(),
    .query(({ input }) => pullForm(body(input.body), input.referencePoints, input.strength)),
    .input(z.object({ body: bodyInput, levels: num.optional() }))
    .query(({ input }) => interpolateForm(body(input.body), input.levels)),
  convertFace: protectedProcedure
        origin: vec3.optional(),
        uAxis: vec3.optional(),
        vAxis: vec3.optional(),
        width: num.optional(),
        height: num.optional(),
        segments: num.optional(),
    .query(({ input }) => ({ body: formFromFaceGrid(input), warnings: [] as string[] })),
  validate: protectedProcedure
    .input(z.object({ body: bodyInput }))
    .query(({ input }) => validateForm(body(input.body))),
  browser: protectedProcedure
    .input(z.object({ features: z.array(z.record(z.string(), z.unknown())).max(4096) }))
    .query(({ input }) => formBrowser(input.features)),
