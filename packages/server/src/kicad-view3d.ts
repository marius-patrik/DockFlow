/**
 * KiCad 3D viewer procedures (slices 11 + 41): scene compilation,
 * collision / clearance check, measurement, glTF + VRML + STEP export,
 * STEP/VRML model parsing and workspace model resolution, enclosure
 * overlay parsing, presentation normalisation. Spread into the kicad
 * router as `kicad.view3d.*`, auto-projected as MCP tools. Model files
 * resolve only inside the workspace through the shared path guard.
 */
import { readFile, stat } from 'node:fs/promises';
import { expandPathVariables } from '@dockflow/client/lib/kicad/expand-path-variables';
import type { ModelMesh } from '@dockflow/client/lib/kicad/model-mesh';
import { parseStepModel } from '@dockflow/client/lib/kicad/parse-step-model';
import {
  buildBoardScene,
  componentCollisions,
  crossProbeTarget,
  exportBoardStep,
  exportGltf,
  exportVrml,
  measure3d,
  normalizePresentation,
  PRESET_VIEWS,
} from '@dockflow/client/lib/kicad/view3d';
import { parseVrmlModel } from '@dockflow/client/lib/kicad/vrml-model';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { boardInput, toBoard } from './kicad-board-input';
import { protectedProcedure, t } from './procedure';
import { resolveWorkspacePath } from './resolve-workspace-path';

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const meshInput = z.object({
  name: z.string().max(200),
  vertices: z.array(vec3).max(500_000),
  faces: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()])).max(1_000_000),
  colour: z.string().max(32).optional(),
  opacity: z.number().min(0).max(1).optional(),
});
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
    modelMeshes: z.record(z.string().max(64), z.array(meshInput).max(64)).optional(),
    enclosure: z
      .object({
        meshes: z.array(meshInput).max(64),
        opacity: z.number().min(0).max(1).optional(),
        offset: vec3.optional(),
      })
      .optional(),
  })
  .optional();

const MAX_MODEL_BYTES = 64 * 1024 * 1024;

function parseModelText(text: string, format: 'step' | 'vrml' | 'auto') {
  const resolved = format === 'auto' ? (text.includes('ISO-10303-21') ? 'step' : 'vrml') : format;
  return resolved === 'step' ? parseStepModel(text) : parseVrmlModel(text);
}

const modelFormat = z.enum(['step', 'vrml', 'auto']).default('auto');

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
  crossProbe: protectedProcedure
    .input(z.object({ board: boardInput, reference: z.string().max(64) }))
    .query(({ input }) => crossProbeTarget(toBoard(input.board), input.reference)),
  presentation: protectedProcedure
    .input(z.object({ settings: z.unknown() }))
    .query(({ input }) => normalizePresentation(input.settings)),
  /** Parse STEP/VRML model text server-side into triangulated meshes. */
  model: protectedProcedure
    .input(
      z.object({
        text: z.string().max(MAX_MODEL_BYTES),
        format: modelFormat.optional(),
      }),
    )
    .query(({ input }) => parseModelText(input.text, input.format ?? 'auto')),
  /**
   * Resolve a footprint model path against search paths + path variables
   * inside the workspace; first existing candidate is parsed. Missing
   * or corrupt models return diagnostics (scene keeps its placeholder).
   */
  resolveModel: protectedProcedure
    .input(
      z.object({
        path: z.string().max(1024),
        searchPaths: z.array(z.string().max(1024)).max(32).optional(),
        variables: z.record(z.string().max(64), z.string().max(1024)).optional(),
        projectDir: z.string().max(1024).optional(),
      }),
    )
    .query(async ({ input }) => {
      const expanded = expandPathVariables(
        input.path,
        input.variables ?? {},
        input.projectDir ?? '',
      );
      const candidates = [
        expanded,
        ...(input.searchPaths ?? []).map((dir) => {
          const base = expandPathVariables(dir, input.variables ?? {}, input.projectDir ?? '');
          const name = expanded.split('/').pop() ?? expanded;
          return `${base.replace(/\/$/, '')}/${name}`;
        }),
      ];
      const diagnostics: string[] = [];
      for (const candidate of candidates) {
        if (candidate.includes('${')) {
          diagnostics.push(`unresolved path variable in ${candidate}`);
          continue;
        }
        let abs: string;
        try {
          const resolved = resolveWorkspacePath(candidate.replace(/^\.\//, ''));
          abs = resolved.abs;
          await assertWorkspacePathAllowed(abs);
        } catch {
          diagnostics.push(`model path refused outside workspace: ${candidate}`);
          continue;
        }
        const info = await stat(abs).catch((error: unknown) => {
          ignoreCaughtError(
            'resolve model in kicad view3d',
            error,
            'absent or unreadable path is the expected probe outcome',
          );
          return null;
        });
        if (!info?.isFile()) {
          diagnostics.push(`model not found: ${candidate}`);
          continue;
        }
        if (info.size > MAX_MODEL_BYTES) {
          diagnostics.push(`model too large (${info.size} bytes): ${candidate}`);
          continue;
        }
        const text = await readFile(abs, 'utf8');
        const parsed = parseModelText(
          text,
          /\.wrl$/i.test(candidate) ? 'vrml' : /\.step$|\.stp$/i.test(candidate) ? 'step' : 'auto',
        );
        return {
          resolvedPath: candidate,
          ...parsed,
          diagnostics: [...diagnostics, ...parsed.diagnostics],
        };
      }
      return { resolvedPath: null, meshes: [] as ModelMesh[], diagnostics };
    }),
  /** Parse an enclosure reference model for the transparent overlay. */
  enclosure: protectedProcedure
    .input(
      z.object({
        text: z.string().max(MAX_MODEL_BYTES),
        format: modelFormat.optional(),
        opacity: z.number().min(0).max(1).default(0.35),
        offset: vec3.optional(),
      }),
    )
    .query(({ input }) => ({
      ...parseModelText(input.text, input.format ?? 'auto'),
      opacity: input.opacity,
      offset: input.offset ?? [0, 0, 0],
    })),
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
  exportStep: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        options: optionsInput,
        includeComponents: z.boolean().optional(),
        onlyReferences: z.array(z.string().max(64)).max(10000).optional(),
        excludeReferences: z.array(z.string().max(64)).max(10000).optional(),
        projectName: z.string().max(128).optional(),
      }),
    )
    .query(({ input }) => ({
      filename: `${input.projectName ?? 'board'}.step`,
      content: exportBoardStep(toBoard(input.board), {
        ...input.options,
        ...omitUndefined({
          includeComponents: input.includeComponents,
          onlyReferences: input.onlyReferences,
          excludeReferences: input.excludeReferences,
          projectName: input.projectName,
        }),
      }),
    })),
});
