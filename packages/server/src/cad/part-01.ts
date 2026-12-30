/** cad router procedures, part 1 of 4 — merged by ../cad.ts. */

import { cadDesigns } from '@dockflow/client/db/schema';
import { calibrateCanvas } from '@dockflow/client/lib/cad/calibrate-canvas';
import { configurationsFromCsv } from '@dockflow/client/lib/cad/configurations-from-csv';
import { configurationsToCsv } from '@dockflow/client/lib/cad/configurations-to-csv';
import { copyAppearanceToCustom } from '@dockflow/client/lib/cad/copy-appearance-to-custom';
import { copyMaterialToCustom } from '@dockflow/client/lib/cad/copy-material-to-custom';
import { deleteFeatureWithHealing } from '@dockflow/client/lib/cad/delete-feature-with-healing';
import { CAD_RECOVERY_PREFIX } from '@dockflow/client/lib/cad/documents';
import { enrichBodyResults } from '@dockflow/client/lib/cad/enrich-body-results';
import { explodeAssembly } from '@dockflow/client/lib/cad/explode-assembly';
import { findAppearance } from '@dockflow/client/lib/cad/find-appearance';
import { findMaterial } from '@dockflow/client/lib/cad/find-material';
import { GENERATIVE_METHODS } from '@dockflow/client/lib/cad/generative';
import { isCadCollabRowName } from '@dockflow/client/lib/cad/is-cad-collab-row-name';
import { isCadVersionRowName } from '@dockflow/client/lib/cad/is-cad-version-row-name';
import { massAnalysis } from '@dockflow/client/lib/cad/mass-analysis';
import { APPEARANCE_LIBRARY, PHYSICAL_MATERIAL_LIBRARY } from '@dockflow/client/lib/cad/materials';
import { modelParameters } from '@dockflow/client/lib/cad/model-parameters';
import { normalizeCadDocumentMeta } from '@dockflow/client/lib/cad/normalize-cad-document-meta';
import { parametersFromCsv } from '@dockflow/client/lib/cad/parameters-from-csv';
import { parametersToCsv } from '@dockflow/client/lib/cad/parameters-to-csv';
import { resolveAppearance } from '@dockflow/client/lib/cad/resolve-appearance';
import {
  compareResults,
  probeResult,
  SIMULATION_STUDY_TYPES,
} from '@dockflow/client/lib/cad/simulation';
import { snapshotConfiguration } from '@dockflow/client/lib/cad/snapshot-configuration';
import type {
  CadConstraint,
  CadDesign,
  CadMassProperties,
  CadRecomputeResult,
  CadSimulationStudy,
} from '@dockflow/client/lib/cad-types';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { assemblyRequest } from '../assembly-request';
import { assertWriteBaseCurrent } from '../assert-write-base-current';
import {
  assertCadCanSave,
  recordCadSaveActivity,
  resolveCadDesignAccess,
} from '../cad-collaboration';
import {
  constraintInput,
  designInput,
  entityInput,
  num,
  pointRefInput,
  simulationStudyInput,
} from '../cad-input';
import { cadKernelInstalled } from '../cad-kernel-installed';
import { snapshotCadVersion } from '../cad-versioning';
import { callCadKernel } from '../call-cad-kernel';
import { hasAssembly } from '../has-assembly';
import { protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { syncNodeIdentity } from '../sync-node-identity';
import { trashNodeIdentity } from '../trash-node-identity';
import { trashedNodeSourceIds } from '../trashed-node-source-ids';
import { findStudy } from './find-study';
import { kernel } from './kernel';
import { solveSketchPlanegcs } from './planegcs-solve';
import { prepareDesign } from './prepare-design';
import { prepareDesignWithReport } from './prepare-design-with-report';
import { recomputeDesign } from './recompute-design';
import { runStudy } from './run-study';
import { MAX_STEP_BASE64 } from './shared';
import { simulationReportPdf } from './simulation-report-pdf';
import { toClient } from './to-client';
import { withHistoryStates } from './with-history-states';

export const cadProceduresPart01 = {
  kernelStatus: protectedProcedure.query(async () => {
    if (!cadKernelInstalled()) return { installed: false, kernel: null };
    try {
      const health = await callCadKernel<{ kernel: string }>({ op: 'health' });
      return { installed: true, kernel: health.kernel };
    } catch (error) {
      ignoreCaughtError(
        'kernel status in cad',
        error,
        'optional status query; the fallback reports unknown',
      );
      return { installed: false, kernel: null };
    }
  }),
  list: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (updated_at, id) desc (database.md
      // §22): no OFFSET, so concurrent saves cannot shift a page.
      // Rows carry their full design JSON, so the page cap is 100.
      const limit = input?.limit ?? 50;
      const cursor = input?.cursor ? decodeKeysetCursor(input.cursor) : null;
      const cursorId = cursor ? Number(cursor.id) : null;
      if (cursor && (!Number.isInteger(cursorId) || (cursorId as number) < 1)) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(cadDesigns)
        .where(
          and(
            eq(cadDesigns.userId, ctx.session.user.id),
            cursor
              ? or(
                  lt(cadDesigns.updatedAt, new Date(cursor.createdAt)),
                  and(
                    eq(cadDesigns.updatedAt, new Date(cursor.createdAt)),
                    lt(cadDesigns.id, cursorId as number),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(cadDesigns.updatedAt), desc(cadDesigns.id))
        .limit(limit + 1);
      const trashed = await trashedNodeSourceIds(db, {
        ownerId: ctx.session.user.id,
        kind: 'cad',
        sourceIds: rows.map((row) => row.id),
      });
      const hidden = new Set(
        rows
          .filter(
            (row) =>
              trashed.has(row.id) ||
              row.name.startsWith(CAD_RECOVERY_PREFIX) ||
              isCadVersionRowName(row.name) ||
              isCadCollabRowName(row.name) ||
              normalizeCadDocumentMeta((row.document as CadDesign)?.documentMeta).trashedAt,
          )
          .map((row) => row.id),
      );
      const page = cadKeysetPage(rows, limit, hidden);
      return {
        items: page.items.map((row) => ({
          id: row.id,
          name: row.name,
          updatedAt: row.updatedAt.toISOString(),
        })),
        nextCursor: page.nextCursor,
      };
    }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      return { ...toClient(access.row), collabRole: access.role };
    }),
  create: protectedProcedure
    .input(z.object({ name: z.string().trim().min(1).max(200), document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(cadDesigns)
        .values({ userId: ctx.session.user.id, name: input.name, document: input.document })
        .returning();
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'cad',
        sourceId: row!.id,
        name: row!.name,
      });
      await snapshotCadVersion(ctx.session.user, row!.id, input.document as CadDesign, {
        source: 'save',
      });
      return toClient(row!);
    }),
  save: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: z.string().trim().min(1).max(200).optional(),
        document: designInput.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      assertCadCanSave(access, ctx.session.user);
      if (input.baseUpdatedAt) {
        assertWriteBaseCurrent(input.baseUpdatedAt, access.row.updatedAt);
      }
      const [row] = await db
        .update(cadDesigns)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.document !== undefined ? { document: input.document } : {}),
          updatedAt: new Date(),
        })
        .where(eq(cadDesigns.id, input.id))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      await syncNodeIdentity(db, {
        ownerId: row.userId,
        kind: 'cad',
        sourceId: row.id,
        name: row.name,
      });
      if (input.document !== undefined) {
        await snapshotCadVersion(
          {
            id: access.row.userId,
            name: ctx.session.user.name,
            email: ctx.session.user.email,
          },
          row.id,
          row.document as CadDesign,
          { source: 'save' },
        );
      }
      await recordCadSaveActivity(access, ctx.session.user);
      return { ...toClient(row), collabRole: access.role };
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select({ id: cadDesigns.id, name: cadDesigns.name })
        .from(cadDesigns)
        .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      }
      // Delete = trash (database.md §11); purge hard-deletes.
      await trashNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'cad',
        sourceId: row.id,
        name: row.name,
      });
      return { deleted: true, trashed: true };
    }),
  solveSketch: protectedProcedure
    .input(
      z.object({
        entities: z.array(entityInput).max(10000),
        constraints: z.array(constraintInput).max(10000),
        drag: z.object({ point: pointRefInput, x: num, y: num }).optional(),
      }),
    )
    .mutation(async ({ input }) =>
      solveSketchPlanegcs(
        input.entities.map((entity) => omitUndefined(entity)),
        input.constraints as CadConstraint[],
        input.drag,
      ),
    ),
  recompute: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const prepared = prepareDesignWithReport(document);
      return enrichBodyResults(
        document,
        withHistoryStates(await recomputeDesign(ctx.session.user.id, document, prepared), prepared),
      );
    }),
  /** Force a full rebuild (§9): every feature replays through the
   * kernel; there is no incremental cache to bypass, so this is the
   * recompute pipeline run explicitly end to end. */
  recomputeAll: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const prepared = prepareDesignWithReport(document);
      return enrichBodyResults(
        document,
        withHistoryStates(await recomputeDesign(ctx.session.user.id, document, prepared), prepared),
      );
    }),
  /** Delete a feature, healing references to it (§9); returns the new
   * document plus every heal applied, for the confirmation prompt. */
  deleteFeature: protectedProcedure
    .input(z.object({ document: designInput, featureId: z.string().min(1).max(100) }))
    .mutation(async ({ input }) => {
      try {
        return deleteFeatureWithHealing(input.document as CadDesign, input.featureId);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'delete failed',
        });
      }
    }),
  /** Every numeric feature input as a model parameter (§9). */
  modelParameters: protectedProcedure
    .input(z.object({ document: designInput }))
    .query(async ({ input }) => modelParameters(input.document as CadDesign)),
  exportParametersCsv: protectedProcedure
    .input(z.object({ document: designInput }))
    .query(async ({ input }) => ({
      csv: parametersToCsv((input.document as CadDesign).parameters ?? []),
    })),
  importParametersCsv: protectedProcedure
    .input(z.object({ csv: z.string().max(1_000_000) }))
    .mutation(async ({ input }) => {
      try {
        return { parameters: parametersFromCsv(input.csv) };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'parameter CSV import failed',
        });
      }
    }),
  exportConfigurationsCsv: protectedProcedure
    .input(z.object({ document: designInput }))
    .query(async ({ input }) => ({ csv: configurationsToCsv(input.document as CadDesign) })),
  importConfigurationsCsv: protectedProcedure
    .input(z.object({ csv: z.string().max(1_000_000) }))
    .mutation(async ({ input }) => {
      try {
        return { configurations: configurationsFromCsv(input.csv) };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'configuration CSV import failed',
        });
      }
    }),
  /** Snapshot current values/suppression as a configuration variant. */
  snapshotConfiguration: protectedProcedure
    .input(
      z.object({
        document: designInput,
        id: z.string().min(1).max(100),
        name: z.string().trim().min(1).max(200),
      }),
    )
    .mutation(async ({ input }) => ({
      configuration: snapshotConfiguration(input.document as CadDesign, input.id, input.name),
    })),
  exportStep: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(ctx.session.user.id, document, prepareDesign);
        return kernel<{ dataBase64: string; mass: CadMassProperties }>({
          op: 'exportAssemblyStep',
          instances,
        });
      }
      return kernel<{ dataBase64: string; mass: CadMassProperties }>({
        op: 'exportStep',
        design: prepareDesign(document),
      });
    }),
  /** Assembly analysis: transforms, joint states, diagnostics, BOM,
   * interference volumes, clearances, exploded-view transforms. */
  assemblyAnalysis: protectedProcedure
    .input(
      z.object({
        document: designInput,
        explodeFactor: num.min(0).max(10).optional(),
        clearanceThreshold: num.min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { evaluation, instances } = await assemblyRequest(
        ctx.session.user.id,
        input.document as CadDesign,
        prepareDesign,
      );
      const result = await kernel<CadRecomputeResult>({
        op: 'assembly',
        instances,
        massOnly: true,
      });
      const threshold = input.clearanceThreshold ?? 1;
      return {
        instances: evaluation.instances.map((entry) => ({
          instanceId: entry.instance.id,
          name: entry.instance.name,
          definitionId: entry.instance.definitionId,
          depth: entry.depth,
          path: entry.path,
          grounded: entry.instance.grounded ?? false,
          phantom: entry.instance.phantom ?? false,
          matrix: entry.matrix,
        })),
        joints: evaluation.joints.map((state) => ({
          jointId: state.joint.id,
          name: state.joint.name,
          type: state.joint.type,
          values: state.values,
          clamped: state.clamped,
        })),
        diagnostics: evaluation.diagnostics,
        bom: evaluation.bom,
        mass: result.mass,
        assembly: result.assembly,
        clearanceWarnings: (result.assembly?.clearances ?? []).filter(
          (entry) => entry.distance < threshold,
        ),
        exploded: explodeAssembly(evaluation, input.explodeFactor ?? 0.5),
      };
    }),
  /** Joint-origin placement snap (§8): nearest face-centre / edge-
   * midpoint / vertex / hole-axis candidate to a picked point. */
  jointOriginSnap: protectedProcedure
    .input(
      z.object({
        point: z.tuple([num, num, num]),
        toleranceMm: num.min(0).max(1000),
        candidates: z
          .array(
            z.object({
              id: z.string().min(1).max(200),
              kind: z.enum(['face-centre', 'edge-midpoint', 'vertex', 'hole-axis']),
              position: z.tuple([num, num, num]),
              axis: z.tuple([num, num, num]).optional(),
            }),
          )
          .max(10000),
      }),
    )
    .query(({ input }) => ({
      snap: snapJointOrigin(input.point, input.candidates, input.toleranceMm),
    })),
  importStep: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(200),
        dataBase64: z.string().max(MAX_STEP_BASE64),
      }),
    )
    .mutation(async ({ input }) => {
      const result = await kernel<CadRecomputeResult & { stepBase64: string }>({
        op: 'importStep',
        dataBase64: input.dataBase64,
      });
      return { name: input.name, ...result };
    }),
  exportIges: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ input }) =>
      kernel<{ dataBase64: string; mass: CadMassProperties }>({
        op: 'exportIges',
        design: prepareDesign(input.document as CadDesign),
      }),
    ),
  importIges: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(200),
        dataBase64: z.string().max(MAX_STEP_BASE64),
      }),
    )
    .mutation(async ({ input }) => {
      const result = await kernel<CadRecomputeResult & { igesBase64: string }>({
        op: 'importIges',
        dataBase64: input.dataBase64,
      });
      return { name: input.name, ...result };
    }),
  /** Physical material library (§10): density/strength/modulus/thermal. */
  materialLibrary: protectedProcedure.query(async () => PHYSICAL_MATERIAL_LIBRARY),
  /** Appearance library (§10): PBR colour/roughness/metalness/texture. */
  appearanceLibrary: protectedProcedure.query(async () => APPEARANCE_LIBRARY),
  /** Assign a physical material to the body or one component instance. */
  assignMaterial: protectedProcedure
    .input(
      z.object({
        document: designInput,
        materialId: z.string().min(1).max(100),
        instanceId: z.string().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = input.document as CadDesign;
      if (!findMaterial(document, input.materialId)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `unknown CAD material ${input.materialId}`,
        });
      }
      return {
        document: input.instanceId
          ? {
              ...document,
              componentMaterialIds: {
                ...document.componentMaterialIds,
                [input.instanceId]: input.materialId,
              },
            }
          : { ...document, bodyMaterialId: input.materialId },
      };
    }),
  /** Copy a library material into the design as an editable custom. */
  copyMaterial: protectedProcedure
    .input(
      z.object({
        document: designInput,
        materialId: z.string().min(1).max(100),
        newId: z.string().min(1).max(100),
        name: z.string().trim().min(1).max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return {
          document: copyMaterialToCustom(
            input.document as CadDesign,
            input.materialId,
            input.newId,
            input.name,
          ),
        };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'material copy failed',
        });
      }
    }),
  /** Assign an appearance to the body, or override one face; clearing
   * a face override returns that face to the body appearance. */
  assignAppearance: protectedProcedure
    .input(
      z.object({
        document: designInput,
        appearanceId: z.string().min(1).max(100).optional(),
        faceIndex: z.number().int().min(0).max(10_000_000).optional(),
        clearFace: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = input.document as CadDesign;
      if (input.clearFace && input.faceIndex !== undefined) {
        const faceAppearanceIds = { ...document.faceAppearanceIds };
        delete faceAppearanceIds[String(input.faceIndex)];
        return { document: { ...document, faceAppearanceIds } };
      }
      if (!input.appearanceId || !findAppearance(document, input.appearanceId)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `unknown CAD appearance ${input.appearanceId ?? ''}`,
        });
      }
      return {
        document:
          input.faceIndex !== undefined
            ? {
                ...document,
                faceAppearanceIds: {
                  ...document.faceAppearanceIds,
                  [String(input.faceIndex)]: input.appearanceId,
                },
              }
            : {
                ...document,
                bodyAppearanceId: input.appearanceId,
                appearanceFollowsMaterial: false,
              },
      };
    }),
  copyAppearance: protectedProcedure
    .input(
      z.object({
        document: designInput,
        appearanceId: z.string().min(1).max(100),
        newId: z.string().min(1).max(100),
        name: z.string().trim().min(1).max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: copyAppearanceToCustom(
        input.document as CadDesign,
        input.appearanceId,
        input.newId,
        input.name,
      ),
    })),
  /** Effective appearance for the body or a face (override → synced
   * material appearance → body appearance), as the viewport renders. */
  resolveAppearance: protectedProcedure
    .input(
      z.object({
        document: designInput,
        faceIndex: z.number().int().min(0).max(10_000_000).optional(),
      }),
    )
    .query(async ({ input }) => resolveAppearance(input.document as CadDesign, input.faceIndex)),
  /** Mass per entry + total + mass-weighted centroid (§10). */
  massAnalysis: protectedProcedure
    .input(
      z.object({
        document: designInput,
        entries: z
          .array(
            z.object({
              id: z.string().min(1).max(100),
              volumeMm3: num,
              centroid: z.tuple([num, num, num]).optional(),
              materialId: z.string().min(1).max(100).optional(),
            }),
          )
          .max(1000),
      }),
    )
    .query(async ({ input }) => massAnalysis(input.document as CadDesign, input.entries)),
  /** Two-point canvas calibration (§10). */
  calibrateCanvas: protectedProcedure
    .input(
      z.object({
        document: designInput,
        canvasId: z.string().min(1).max(100),
        from: num,
        to: num,
        distanceMm: num.positive(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = input.document as CadDesign;
      const canvas = (document.canvases ?? []).find((entry) => entry.id === input.canvasId);
      if (!canvas) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown canvas ${input.canvasId}` });
      }
      try {
        const calibrated = calibrateCanvas(canvas, input.from, input.to, input.distanceMm);
        return {
          document: {
            ...document,
            canvases: (document.canvases ?? []).map((entry) =>
              entry.id === input.canvasId ? calibrated : entry,
            ),
          },
        };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'canvas calibration failed',
        });
      }
    }),

  /** Decal chain-faces continuation (§10): split a decal across the
   * ordered adjacent faces it crosses, per-face UV polygons + world
   * points and the uncovered fraction past the chain. */
  decalChain: protectedProcedure
    .input(
      z.object({
        faces: z
          .array(
            z.object({
              id: z.string().min(1).max(100),
              widthMm: num.positive(),
              vMinMm: num.optional(),
              vMaxMm: num.optional(),
              origin: z.tuple([num, num, num]),
              tangent: z.tuple([num, num, num]),
              bitangent: z.tuple([num, num, num]),
              normal: z.tuple([num, num, num]),
            }),
          )
          .min(1)
          .max(256),
        widthMm: num.positive(),
        heightMm: num.positive(),
        centreSMm: num,
        centreVMm: num.optional(),
        rotationDeg: num.optional(),
        opacity: num.min(0).max(1).optional(),
        surfaceOffsetMm: num.min(0).optional(),
      }),
    )
    .mutation(({ input }) => {
      try {
        return splitDecalAcrossChain(input);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'decal chain split failed',
        });
      }
    }),

  /** Simulation study types (§11). */
  simulationStudyTypes: protectedProcedure.query(async () => SIMULATION_STUDY_TYPES),
  /** Solve one study (by id from the design, or an ad-hoc study). */
  simulationSolve: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyId: z.string().min(1).max(100).optional(),
        study: simulationStudyInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const study =
        (input.study as CadSimulationStudy | undefined) ?? findStudy(document, input.studyId ?? '');
      return runStudy(ctx.session.user.id, document, study);
    }),
  /** Mesh convergence: same study at increasing refinement. */
  simulationConvergence: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyId: z.string().min(1).max(100),
        divisions: z.array(z.number().int().min(2).max(14)).min(2).max(5),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const study = findStudy(document, input.studyId);
      const rows = [];
      for (const divisions of input.divisions) {
        const result = await runStudy(ctx.session.user.id, document, { ...study, divisions });
        rows.push({
          divisions,
          elements: result.mesh.elements,
          maxVonMisesMpa: result.maxVonMisesMpa ?? null,
          maxDisplacementMm: result.maxDisplacementMm ?? null,
          maxTemperatureC: result.maxTemperatureC ?? null,
        });
      }
      return rows;
    }),
  /** Headline comparison between two studies / design versions. */
  simulationCompare: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyIdA: z.string().min(1).max(100),
        studyIdB: z.string().min(1).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const a = await runStudy(ctx.session.user.id, document, findStudy(document, input.studyIdA));
      const b = await runStudy(ctx.session.user.id, document, findStudy(document, input.studyIdB));
      return compareResults(a, b);
    }),
  /** Probe solved values at a point. */
  simulationProbe: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyId: z.string().min(1).max(100),
        point: z.tuple([num, num, num]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const result = await runStudy(
        ctx.session.user.id,
        document,
        findStudy(document, input.studyId),
      );
      return probeResult(result, input.point);
    }),
  /** PDF report for a solved study (base64). */
  simulationReport: protectedProcedure
    .input(z.object({ document: designInput, studyId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) =>
      simulationReportPdf(ctx.session.user.id, input.document as CadDesign, input.studyId),
    ),
  /** Generative manufacturing methods (§12). */
  generativeMethods: protectedProcedure.query(async () => GENERATIVE_METHODS),
};
