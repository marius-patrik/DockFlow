import { num } from './cad-input';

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
const _bodyInput = z.object({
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
