/**
 * KiCad 3D viewer procedures (slice 11): scene compilation, collision /
 * clearance check, measurement, glTF + VRML export. Spread into the kicad
 * router as `kicad.view3d.*`, auto-projected as MCP tools.
 */
import { z } from 'zod';
import {
  buildBoardScene,
  componentCollisions,
  exportGltf,
  exportVrml,
  measure3d,
  PRESET_VIEWS,
} from '../lib/kicad/view3d';
import { omitUndefined } from '../lib/omit-undefined';
import { boardInput, toBoard } from './kicad-board-input';
import { protectedProcedure, t } from './procedure';

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const optionsInput = z
  .object({
    maskColour: z.string().max(32).optional(),
    finish: z.enum(['hasl', 'enig', 'osp']).optional(),
    showCopper: z.boolean().optional(),
    showSilk: z.boolean().optional(),
    showPaste: z.boolean().optional(),
    showComponents: z.boolean().optional(),
    showBoard: z.boolean().optional(),
    explode: z.number().min(0).max(1).optional(),
    models: z
      .record(
        z.string().max(64),
        z.object({
          height: z.number().positive().max(1000).optional(),
          offset: vec3.optional(),
          rotation: vec3.optional(),
          scale: vec3.optional(),
          missing: z.boolean().optional(),
        }),
      )
      .optional(),
  })
  .optional();

export const kicadView3dRouter = t.router({
  scene: protectedProcedure
    .input(z.object({ board: boardInput, options: optionsInput }))
    .query(({ input }) => buildBoardScene(toBoard(input.board), input.options)),
  collisions: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        options: optionsInput,
        minClearance: z.number().min(0).max(100).optional(),
      }),
    )
    .query(({ input }) =>
      componentCollisions(
        toBoard(input.board),
        omitUndefined({
          ...input.options,
          minClearance: input.minClearance,
        }),
      ),
    ),
  measure: protectedProcedure
    .input(z.object({ a: vec3, b: vec3 }))
    .query(({ input }) => measure3d(input.a, input.b)),
  presetViews: protectedProcedure.query(() => PRESET_VIEWS),
  exportGltf: protectedProcedure
    .input(z.object({ board: boardInput, options: optionsInput }))
    .query(({ input }) => ({
      filename: 'board.gltf',
      content: exportGltf(toBoard(input.board), input.options),
    })),
  exportVrml: protectedProcedure
    .input(z.object({ board: boardInput, options: optionsInput }))
    .query(({ input }) => ({
      filename: 'board.wrl',
      content: exportVrml(toBoard(input.board), input.options),
    })),
});
