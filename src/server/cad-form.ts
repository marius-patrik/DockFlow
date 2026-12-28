import { z } from 'zod';
import {
  analyzeForm,
  bridgeForm,
  clearFormSymmetry,
  editForm,
  expandFormSymmetry,
  fillFormHole,
  formBrowser,
  formCatalogue,
  formFromFaceGrid,
  formPrimitive,
  formPrimitiveNet,
  insertFormEdge,
  insertFormPoint,
  interpolateForm,
  mergeFormEdges,
  normalizeFormBody,
  pullForm,
  resolveForm,
  setFormCrease,
  subdivideForm,
  thickenForm,
  validateForm,
  weldFormVertices,
} from '../lib/cad/form';
import type { CadFormFeature } from '../lib/cad-types';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Form / T-spline sculpting procedures (Fusion parity §6, slice 33;
 * contracts docs/plans/cad-form.md and
 * .agents/notes/plans/cad-form-sculpting.md): catalogue, primitives
 * (body and primitive-net shapes), feature resolution, edit-form
 * transforms, topology operations, symmetry, thicken/pull, analysis,
 * interpolation (body and feature shapes), B-rep face conversion,
 * validation, browser.
 * Auto-MCP (dockflow_cad_form_*).
 */

const vec3 = z.tuple([num, num, num]);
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
});
const body = (input: z.infer<typeof bodyInput>) => normalizeFormBody(input).body;
const index = z.number().int().min(0).max(20000);

export const cadFormRouter = t.router({
  catalogue: protectedProcedure.query(() => formCatalogue()),
  primitive: protectedProcedure
    .input(
      z.union([
        z.object({
          kind: z.enum(['box', 'cylinder', 'sphere', 'torus', 'quadball', 'plane', 'pipe']),
          size: num.optional(),
          segments: num.optional(),
        }),
        z.object({
          primitive: z.enum(['box', 'cylinder', 'sphere', 'torus', 'quadball', 'plane', 'pipe']),
          size: vec3,
          segments: z.tuple([num, num]).optional(),
          origin: vec3.optional(),
        }),
      ]),
    )
    .query(({ input }) =>
      'primitive' in input
        ? formPrimitiveNet(input.primitive, input.size, input.segments, input.origin)
        : formPrimitive(input.kind, input.size, input.segments),
    ),
  resolve: protectedProcedure
    .input(z.object({ feature: z.record(z.string(), z.unknown()) }))
    .query(({ input }) => resolveForm(input.feature)),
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
  edit: protectedProcedure
    .input(
      z.object({
        body: bodyInput,
        mode: z.enum(['face', 'edge', 'vertex']).optional(),
        ids: z.array(index).max(4096).optional(),
        translate: vec3.optional(),
        rotateDeg: num.optional(),
        axis: z.enum(['x', 'y', 'z']).optional(),
        scaleFactor: num.optional(),
        falloffMm: num.optional(),
      }),
    )
    .query(({ input }) => editForm(body(input.body), input)),
  topology: protectedProcedure
    .input(
      z.object({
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
        levels: num.optional(),
      }),
    )
    .query(({ input }) => {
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
    }),
  thicken: protectedProcedure
    .input(
      z.object({
        body: bodyInput,
        thickness: num,
        direction: z.enum(['inside', 'outside', 'both']).optional(),
      }),
    )
    .query(({ input }) => thickenForm(body(input.body), input.thickness, input.direction)),
  pull: protectedProcedure
    .input(
      z.object({
        body: bodyInput,
        referencePoints: z.array(vec3).max(4096),
        strength: num.optional(),
      }),
    )
    .query(({ input }) => pullForm(body(input.body), input.referencePoints, input.strength)),
  interpolate: protectedProcedure
    .input(
      z.union([
        z.object({ body: bodyInput, levels: num.optional() }),
        z.object({ feature: z.record(z.string(), z.unknown()), levels: num.optional() }),
      ]),
    )
    .query(({ input }) => {
      if ('feature' in input) {
        const resolved = resolveForm(input.feature as Partial<CadFormFeature>) as unknown as {
          net: Parameters<typeof interpolateForm>[0];
        };
        return interpolateForm(resolved.net, input.levels ?? 1);
      }
      return interpolateForm(body(input.body), input.levels);
    }),
  convertFace: protectedProcedure
    .input(
      z.object({
        origin: vec3.optional(),
        uAxis: vec3.optional(),
        vAxis: vec3.optional(),
        width: num.optional(),
        height: num.optional(),
        segments: num.optional(),
      }),
    )
    .query(({ input }) => ({ body: formFromFaceGrid(input), warnings: [] as string[] })),
  validate: protectedProcedure
    .input(z.object({ body: bodyInput }))
    .query(({ input }) => validateForm(body(input.body))),
  browser: protectedProcedure
    .input(z.object({ features: z.array(z.record(z.string(), z.unknown())).max(4096) }))
    .query(({ input }) => formBrowser(input.features)),
});
 * contract docs/plans/cad-form.md): catalogue, primitives, edit-form
 * transforms, topology operations, symmetry, thicken/pull,
 * interpolation, B-rep face conversion, validation, browser.
        kind: z.enum(['box', 'cylinder', 'sphere', 'torus', 'quadball', 'plane', 'pipe']),
        size: num.optional(),
    .query(({ input }) => formPrimitive(input.kind, input.size, input.segments)),
  primitiveNet: protectedProcedure
        primitive: z.enum(['box', 'cylinder', 'sphere', 'torus', 'quadball', 'plane', 'pipe']),
        size: vec3,
        segments: z.tuple([num, num]).optional(),
      formPrimitiveNet(input.primitive, input.size, input.segments, input.origin),
  analyze: protectedProcedure.input(z.object({ body: bodyInput })).query(({ input }) => {
    const net = body(input.body);
    return analyzeForm({
      vertices: net.vertices,
      faces: net.faces,
      creases: (net.creases ?? []).map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`),
    });
  }),
    .input(z.object({ body: bodyInput, levels: num.optional() }))
    .query(({ input }) => interpolateForm(body(input.body), input.levels)),
