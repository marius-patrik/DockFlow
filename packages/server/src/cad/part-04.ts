import {
  colourMapLegend,
  dimensionLabel,
  formatCadCount,
  formatCadDate,
  formatCadNumber,
  normalizeCadLocale,
  viewportContrastCheck,
} from '@dockflow/plugin-cad/functions/accessibility';
import type {
  CadDesign,
  CadMassProperties,
  CadRecomputeResult,
} from '@dockflow/plugin-cad/functions/cad-types';
import {
  CAD_FEATURE_MATRIX,
  CAD_FIXTURES,
  type CadHarnessId,
  type CadVerificationCheck,
  compareFeatureMatrix,
  compareMassProperties,
  compareStepRoundTrip,
  runPureVerification,
  verificationCatalogue,
  verificationReport,
} from '@dockflow/plugin-cad/functions/verification';
import { z } from 'zod';
import { assemblyRequest } from '../assembly-request';
import { cadBodiesRouter } from '../cad-bodies';
import { cadCollaborationRouter } from '../cad-collaboration';
import { cadContactSetsRouter } from '../cad-contact-sets';
import { cadCornerSeamRouter } from '../cad-corner-seam';
import { cadDocumentsRouter } from '../cad-documents';
import { cadDressUpRouter } from '../cad-dress-up';
import { cadEmbossRouter } from '../cad-emboss';
import { createCadExportRouter } from '../cad-export';
import { cadFormRouter } from '../cad-form';
import { cadHistoryRouter } from '../cad-history';
import { cadHoleThreadRouter } from '../cad-hole-thread';
import { cadImportRouter } from '../cad-import';
import { num } from '../cad-input';
import { cadJointOriginRouter } from '../cad-joint-origin';
import { cadKernelInstalled } from '../cad-kernel';
import { cadLoftRouter } from '../cad-loft';
import { cadModifyRouter } from '../cad-modify';
import { cadPatternRouter } from '../cad-pattern';
import { cadSketchRouter } from '../cad-sketch';
import { cadSolidRouter } from '../cad-solid';
import { cadSplineHandlesRouter } from '../cad-spline-handles';
import { cadSurfaceRouter } from '../cad-surface';
import { cadTangentPlaneRouter } from '../cad-tangent-plane';
import { cadVersioningRouter } from '../cad-versioning';
import { cadViewportRouter } from '../cad-viewport';
import { protectedProcedure } from '../procedure';
import {
  camSetupSheetForExport,
  drawingPdfForExport,
  findCamSetup,
  kernel,
  prepareDesign,
  simulationReportPdf,
} from './shared';

export const cadProceduresPart04 = {
  accessibilityFormat: protectedProcedure
    .input(
      z.object({
        locale: z.string().max(20).optional(),
        value: num.optional(),
        unit: z.string().max(20).optional(),
        precision: z.number().int().min(0).max(6).optional(),
        dimensionName: z.string().max(100).optional(),
        count: z.number().int().min(0).max(1000000).optional(),
        noun: z.enum(['body', 'feature', 'version', 'component']).optional(),
        date: z.string().max(50).optional(),
        colourMap: z.enum(['viridis', 'cividis', 'monochrome']).optional(),
        legendMin: num.optional(),
        legendMax: num.optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const locale = normalizeCadLocale(input.locale);
      return {
        locale,
        number:
          input.value === undefined
            ? null
            : formatCadNumber(input.value, locale, {
                ...(input.precision === undefined ? {} : { precision: input.precision }),
                ...(input.unit ? { unit: input.unit } : {}),
              }),
        dimension:
          input.value === undefined || !input.dimensionName
            ? null
            : dimensionLabel(
                input.dimensionName,
                input.value,
                input.unit ?? 'mm',
                locale,
                input.precision ?? 2,
              ),
        count:
          input.count === undefined
            ? null
            : formatCadCount(input.count, input.noun ?? 'feature', locale),
        date: input.date ? formatCadDate(input.date, locale) : null,
        legend: colourMapLegend(
          input.colourMap ?? 'viridis',
          input.legendMin ?? 0,
          input.legendMax ?? 100,
          input.unit ?? '',
          locale,
        ),
      };
    }),
  accessibilityContrast: protectedProcedure
    .input(
      z.object({
        background: z.string().max(40),
        edge: z.string().max(40),
        face: z.string().max(40),
        highlight: z.string().max(40),
        text: z.string().max(40).optional(),
      }),
    )
    .mutation(async ({ input }) => viewportContrastCheck(input)),
  /** Verification harness (§20): fixture corpus, feature matrix and
   * named harnesses with stated tolerances. Catalogue is kernel-free. */
  verificationCatalogue: protectedProcedure.query(async () => verificationCatalogue()),
  verificationRun: protectedProcedure
    .input(
      z.object({
        harnesses: z
          .array(
            z.enum([
              'fixtures',
              'mass',
              'step',
              'feature-matrix',
              'assembly',
              'sheet-metal',
              'simulation',
              'cam',
              'drawing',
              'sketch-solver',
            ]),
          )
          .max(10)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const wanted = (id: CadHarnessId) => !input.harnesses || input.harnesses.includes(id);
      const checks: CadVerificationCheck[] = runPureVerification(input.harnesses);
      const kernelAvailable = cadKernelInstalled();
      if (kernelAvailable && (wanted('fixtures') || wanted('mass'))) {
        for (const fixture of CAD_FIXTURES) {
          const result = await kernel<CadRecomputeResult>({
            op: 'recompute',
            design: prepareDesign(fixture.design),
          });
          checks.push(...compareMassProperties(fixture, result.mass));
        }
      }
      if (kernelAvailable && wanted('feature-matrix')) {
        for (const entry of CAD_FEATURE_MATRIX) {
          const result = await kernel<CadRecomputeResult>({
            op: 'recompute',
            design: prepareDesign(entry.design),
          });
          checks.push(compareFeatureMatrix(entry, result.mass));
        }
      }
      if (kernelAvailable && wanted('step')) {
        const bracket = CAD_FIXTURES[0];
        const exported = await kernel<{ dataBase64: string; mass: CadMassProperties }>({
          op: 'exportStep',
          design: prepareDesign(bracket.design),
        });
        const imported = await kernel<CadRecomputeResult>({
          op: 'importStep',
          dataBase64: exported.dataBase64,
        });
        checks.push(...compareStepRoundTrip(exported.mass, imported.mass));
      }
      if (kernelAvailable && wanted('assembly')) {
        const overlapping: CadDesign = {
          version: 1,
          units: 'mm',
          features: [],
          componentDefinitions: [
            {
              id: 'plate',
              name: 'Plate',
              features: [
                {
                  id: 'p',
                  kind: 'primitive',
                  name: 'Plate body',
                  shape: 'box',
                  size: [40, 20, 4],
                  origin: [0, 0, 2],
                  operation: 'new',
                },
              ],
            },
          ],
          components: [
            {
              id: 'a',
              name: 'Plate A',
              definitionId: 'plate',
              grounded: true,
              transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
            },
            {
              id: 'b',
              name: 'Plate B',
              definitionId: 'plate',
              transform: { translation: [20, 0, 2], rotation: [0, 0, 0] },
            },
          ],
        };
        const { instances } = await assemblyRequest(
          ctx.session.user.id,
          overlapping,
          prepareDesign,
        );
        const result = await kernel<CadRecomputeResult>({
          op: 'assembly',
          instances,
          massOnly: true,
        });
        const volume = result.assembly?.interference[0]?.volume ?? 0;
        checks.push({
          id: 'assembly.kernel-interference',
          harness: 'assembly',
          label: 'Kernel interference volume of overlapping plates',
          pass: Math.abs(volume - 800) <= 0.8,
          expected: 800,
          actual: Math.round(volume * 1e6) / 1e6,
          tolerance: '±0.1% relative',
          detail: 'OCCT compound interference, analytic overlap 20×20×2 mm',
        });
      }
      return verificationReport(checks, kernelAvailable);
    }),
  /** Documents & projects (§1): templates, library, properties,
   * settings, projects/folders, trash, recovery. */
  documents: cadDocumentsRouter,
  /** Versioning & branching (§1): versions, branch/merge, reference pins. */
  versioning: cadVersioningRouter,
  /** Collaboration (§1): shares, links, presence, comments, lock, offline sync. */
  collaboration: cadCollaborationRouter,
  import: cadImportRouter,
  /** Viewport/navigation/selection (§2): views, display, section,
   * visibility, selection sets, measure/inspect. */
  viewport: cadViewportRouter,
  /** Sketch geometry (§3): builders, transforms, health, snaps. */
  sketch: cadSketchRouter,
  /** Spline tangent handles (§3): magnitude/direction drag, modes. */
  splineHandles: cadSplineHandlesRouter,
  /** Hole + thread depth (§4): catalogue, resolution, hole plans. */
  holeThread: cadHoleThreadRouter,
  /** Fillet + chamfer dress-up depth (§4): catalogue, resolution. */
  dressUp: cadDressUpRouter,
  /** Patterns & mirror depth (§4): catalogue, resolution. */
  pattern: cadPatternRouter,
  /** Emboss / deboss (§4): catalogue, cylindrical-face resolution. */
  emboss: cadEmbossRouter,
  /** Solid sweep (§4): orientation/twist/scale catalogue, stations. */
  solid: cadSolidRouter,
  /** Loft (§4): guide rails, centreline, end conditions, sections. */
  loft: cadLoftRouter,
  /** Joint origin placement (§8): snap to face/edge/vertex/hole. */
  jointOrigin: cadJointOriginRouter,
  /** Contact sets (§8): collide-and-push solving for drag/motion. */
  contactSets: cadContactSetsRouter,
  /** Export breadth (§1): STEP/IGES/meshes, selection, batch, BOM,
   * parameters, sketch/flat DXF, CAM/simulation/drawing reports. */
  export: createCadExportRouter({
    prepareDesign,
    drawingPdf: drawingPdfForExport,
    simulationReport: simulationReportPdf,
    camSetupSheet: async (userId, document, setupId) =>
      camSetupSheetForExport(
        userId,
        document,
        setupId
          ? findCamSetup(document, setupId)
          : (document.camSetups?.[0] ?? findCamSetup(document, '')),
      ),
  }),
  modify: cadModifyRouter,
  /** Tangent construction plane (§4): catalogue, frame resolution. */
  tangentPlane: cadTangentPlaneRouter,
  /** Surface depth (§5): catalogue, resolution, continuity analysis. */

  /** Surface depth (§5): catalogue, resolution, continuity analysis. */
  surface: cadSurfaceRouter,
  /** Bodies & components (§4): many bodies per component, conversion,
   * ground/rigid groups, component origins. */
  bodies: cadBodiesRouter,
  /** Form / T-spline sculpting (§6): catalogue, resolution, analysis,
   * primitives, edit, topology, validate. */

  /** Form / T-spline sculpting (§6): primitives, edit, topology, validate. */
  form: cadFormRouter,
  /** History depth (§9): reorder/edit/repair/timeline/capture/sync. */

  /** History depth (§9): reorder/edit/repair/timeline/capture/sync. */
  history: cadHistoryRouter,
  /** Sheet-metal corner seam / rip (§7): catalogue, resolve, plan. */
  cornerSeam: cadCornerSeamRouter,
};
