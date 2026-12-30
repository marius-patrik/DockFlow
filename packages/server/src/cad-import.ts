import { cadDesigns } from '@dockflow/client/db/schema';
import {
  type CadDesign,
  type CadFeature,
  type CadImportFeature,
  defaultCadDesign,
} from '@dockflow/plugin-cad/functions/cad-types';
import {
  analyseMesh,
  CAD_IMPORT_FORMATS,
  CAD_STANDARD_PARTS,
  type CadImportedMesh,
  type CadImportedSketch,
  type CadImportFormat,
  type CadImportUnit,
  detectImportFormat,
  encodeMeshForFeature,
  healMesh,
  importUnitScale,
  parse3mfModel,
  parseDxf,
  parseObj,
  parsePly,
  parseStl,
  parseSvg,
  scaleMesh,
  scaleSketch,
  standardPartFeatures,
} from '@dockflow/plugin-cad/functions/import';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import JSZip from 'jszip';
import { z } from 'zod';
import { designInput } from './cad-input';
import { cadKernelInstalled } from './cad-kernel-installed';
import { callCadKernel } from './call-cad-kernel';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';

/**
 * Import procedures (Fusion parity §1): format catalogue with honest
 * decoder status, inspect (detect + parse + report), import into a
 * design as an editable base feature / new body / new component /
 * new design (STEP+IGES via OCCT, DXF+SVG to sketches, STL/OBJ/PLY/
 * 3MF mesh bodies with unit scaling + healing), insert component
 * from another design (linked reference), and the standard-part
 * catalogue generated as editable features. Auto-MCP
 * (dockflow_cad_import_*).
 */

const MAX_IMPORT_BASE64 = 96 * 1024 * 1024;
const fileInput = z.object({
  fileName: z.string().trim().min(1).max(300),
  dataBase64: z.string().max(MAX_IMPORT_BASE64),
});
const optionsInput = z.object({
  target: z
    .enum(['base-feature', 'new-body', 'new-component', 'new-design'])
    .default('base-feature'),
  unit: z.enum(['auto', 'mm', 'cm', 'm', 'in', 'ft']).default('auto'),
  heal: z.boolean().default(true),
  stitchToleranceMm: z.number().min(0).max(10).default(0.001),
  operation: z.enum(['new', 'join', 'cut', 'intersect']).optional(),
});

type ImportOptions = z.infer<typeof optionsInput>;

function badRequest(message: string): never {
  throw new TRPCError({ code: 'BAD_REQUEST', message });
}

function decodeBytes(dataBase64: string): Uint8Array {
  try {
    return new Uint8Array(Buffer.from(dataBase64, 'base64'));
  } catch {
    return badRequest('Import data is not valid base64');
  }
}

async function parseMeshFile(
  format: CadImportFormat,
  fileName: string,
  bytes: Uint8Array,
): Promise<CadImportedMesh> {
  switch (format.id) {
    case 'stl':
      return parseStl(bytes, fileName.replace(/\.stl$/i, ''));
    case 'obj':
      return parseObj(new TextDecoder().decode(bytes));
    case 'ply':
      return parsePly(bytes);
    case '3mf': {
      const zip = await JSZip.loadAsync(bytes);
      const model =
        zip.file('3D/3dmodel.model') ??
        Object.values(zip.files).find((entry) => entry.name.toLowerCase().endsWith('.model'));
      if (!model) return badRequest('3MF import: package has no 3D model part');
      return parse3mfModel(await model.async('string'));
    }
    default:
      return badRequest(`${format.label} is not a mesh format`);
  }
}

function parseSketchFile(format: CadImportFormat, bytes: Uint8Array): CadImportedSketch {
  const text = new TextDecoder().decode(bytes);
  return format.id === 'dxf' ? parseDxf(text) : parseSvg(text);
}

function resolveUnit(
  options: ImportOptions,
  declared: CadImportUnit | undefined,
): { unit: CadImportUnit; scale: number; source: string } {
  if (options.unit !== 'auto') {
    return { unit: options.unit, scale: importUnitScale(options.unit), source: 'override' };
  }
  if (declared) return { unit: declared, scale: importUnitScale(declared), source: 'file' };
  return { unit: 'mm', scale: 1, source: 'default (file declares none)' };
}

interface ImportReport {
  format: string;
  label: string;
  kind: string;
  sniffed: string;
  unit: string;
  unitScale: number;
  unitSource: string;
  bodies?: Array<{ name: string; color?: string; material?: string; triangles: number }>;
  layers?: Array<{ name: string; entities: number }>;
  triangles?: number;
  vertices?: number;
  entities?: number;
  volumeMm3?: number;
  areaMm2?: number;
  bbox?: { min: number[]; max: number[] };
  watertight?: boolean;
  openEdges?: number;
  heal?: unknown;
  warnings: string[];
}

async function inspectImport(
  fileName: string,
  bytes: Uint8Array,
  options: ImportOptions,
): Promise<{
  format: CadImportFormat;
  report: ImportReport;
  mesh?: CadImportedMesh;
  sketch?: CadImportedSketch;
  solidMass?: { volume: number; area: number; bbox: { min: number[]; max: number[] } };
}> {
  const detected = detectImportFormat(fileName, bytes);
  if (!detected) return badRequest(`Import: unrecognised file type for ${fileName}`);
  const { format, sniffed } = detected;
  if (format.kind === 'status') {
    return badRequest(
      `${format.label} import is not available: ${format.statusNote ?? format.decoder}`,
    );
  }
  const report: ImportReport = {
    format: format.id,
    label: format.label,
    kind: format.kind,
    sniffed,
    unit: 'mm',
    unitScale: 1,
    unitSource: 'file (kernel units)',
    warnings: [],
  };
  try {
    if (format.kind === 'solid') {
      if (!cadKernelInstalled()) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'CAD kernel (OCCT) is not installed on the server yet',
        });
      }
      const result = await callCadKernel<{
        mass: { volume: number; area: number; bbox: { min: number[]; max: number[] } };
      }>({
        op: format.id === 'iges' ? 'importIges' : 'importStep',
        dataBase64: Buffer.from(bytes).toString('base64'),
        heal: options.heal,
        stitchToleranceMm: options.stitchToleranceMm,
      });
      report.volumeMm3 = result.mass.volume;
      report.areaMm2 = result.mass.area;
      report.bbox = result.mass.bbox;
      report.bodies = [{ name: fileName.replace(/\.[^.]+$/, ''), triangles: 0 }];
      return { format, report, solidMass: result.mass };
    }
    if (format.kind === 'mesh') {
      const parsed = await parseMeshFile(format, fileName, bytes);
      const unit = resolveUnit(options, parsed.declaredUnit);
      report.unit = unit.unit;
      report.unitScale = unit.scale;
      report.unitSource = unit.source;
      let positions = scaleMesh(parsed.positions, unit.scale);
      let indices = parsed.indices;
      if (options.heal) {
        const healed = healMesh(positions, indices, options.stitchToleranceMm);
        positions = healed.positions;
        indices = healed.indices;
        report.heal = healed.report;
      }
      const analysis = analyseMesh(positions, indices);
      report.triangles = analysis.triangles;
      report.vertices = analysis.vertices;
      report.volumeMm3 = Math.abs(analysis.volumeMm3);
      report.areaMm2 = analysis.areaMm2;
      report.bbox = analysis.bbox;
      report.watertight = analysis.watertight;
      report.openEdges = analysis.openEdges;
      report.bodies = parsed.bodies.map((body) => ({
        name: body.name,
        ...(body.color ? { color: body.color } : {}),
        ...(body.material ? { material: body.material } : {}),
        triangles: body.triangleCount,
      }));
      report.warnings = parsed.warnings;
      return {
        format,
        report,
        mesh: { ...parsed, positions, indices },
      };
    }
    const parsed = parseSketchFile(format, bytes);
    const unit = resolveUnit(options, parsed.declaredUnit);
    report.unit = unit.unit;
    report.unitScale = unit.scale;
    report.unitSource = unit.source;
    const sketch = scaleSketch(parsed, unit.scale);
    report.layers = sketch.layers.map((layer) => ({
      name: layer.name,
      entities: layer.entities.length,
    }));
    report.entities = sketch.layers.reduce((sum, layer) => sum + layer.entities.length, 0);
    report.warnings = sketch.warnings;
    return { format, report, sketch };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    return badRequest(error instanceof Error ? error.message : 'Import failed');
  }
}

let importCounter = 0;
function nextImportId(prefix: string): string {
  importCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${importCounter}`;
}

function placeFeatures(
  document: CadDesign,
  features: CadFeature[],
  target: ImportOptions['target'],
  componentName: string,
): CadDesign {
  if (target === 'new-design') {
    return { ...defaultCadDesign(), features };
  }
  if (target === 'new-component') {
    const definitionId = nextImportId('component');
    return {
      ...document,
      componentDefinitions: [
        ...(document.componentDefinitions ?? []),
        { id: definitionId, name: componentName, features },
      ],
      components: [
        ...(document.components ?? []),
        {
          id: nextImportId('instance'),
          name: componentName,
          definitionId,
          transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
        },
      ],
    };
  }
  if (target === 'base-feature') {
    return { ...document, features: [...features, ...document.features] };
  }
  return { ...document, features: [...document.features, ...features] };
}

export const cadImportRouter = t.router({
  catalogue: protectedProcedure.query(async () => ({
    formats: CAD_IMPORT_FORMATS,
    standardParts: CAD_STANDARD_PARTS,
    manufacturerSearch: {
      status: 'provider decision needed',
      note: 'TraceParts-style manufacturer search needs a provider + API key decision; the standard-part catalogue and file import cover the same workflow today.',
    },
  })),

  inspect: protectedProcedure
    .input(fileInput.extend({ options: optionsInput.partial().optional() }))
    .mutation(async ({ input }) => {
      const options = optionsInput.parse(input.options ?? {});
      const { report } = await inspectImport(
        input.fileName,
        decodeBytes(input.dataBase64),
        options,
      );
      return { report };
    }),

  intoDesign: protectedProcedure
    .input(
      fileInput.extend({
        document: designInput.optional(),
        options: optionsInput.partial().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const options = optionsInput.parse(input.options ?? {});
      const bytes = decodeBytes(input.dataBase64);
      const inspected = await inspectImport(input.fileName, bytes, options);
      const { format, report } = inspected;
      const document = (input.document as CadDesign | undefined) ?? defaultCadDesign();
      const baseName = input.fileName.replace(/\.[^.]+$/, '') || 'Imported';
      const hasSolid = document.features.some((feature) => feature.kind !== 'sketch');
      const operation =
        options.operation ??
        (options.target === 'base-feature' || options.target === 'new-design' || !hasSolid
          ? 'new'
          : 'join');
      let features: CadFeature[];
      if (format.kind === 'sketch' && inspected.sketch) {
        features = inspected.sketch.layers.map((layer, index) => ({
          id: nextImportId('sketch'),
          kind: 'sketch' as const,
          name:
            inspected.sketch && inspected.sketch.layers.length > 1
              ? `${baseName} (${layer.name})`
              : `${baseName} sketch`,
          plane: 'XY' as const,
          entities: layer.entities,
          constraints: [],
          ...(index > 0 ? {} : {}),
        }));
        report.warnings = [
          ...report.warnings,
          'Sketch imported without a solid; extrude it to make a body.',
        ];
      } else {
        const feature: CadImportFeature = {
          id: nextImportId('import'),
          kind: 'import',
          name: baseName,
          format: format.id as CadImportFeature['format'],
          sourceName: input.fileName,
          operation,
          unitScale: report.unitScale,
          healed: options.heal,
          stitchToleranceMm: options.stitchToleranceMm,
        };
        if (format.kind === 'solid') {
          feature.dataBase64 = input.dataBase64;
          if (bytes.length > 12 * 1024 * 1024) {
            report.warnings = [
              ...report.warnings,
              'Source file is large; saving the design may exceed the 16 MB document bound.',
            ];
          }
        } else if (inspected.mesh) {
          const encoded = encodeMeshForFeature(inspected.mesh.positions, inspected.mesh.indices);
          feature.mesh = {
            positionsBase64: encoded.positionsBase64,
            indicesBase64: encoded.indicesBase64,
            triangles: encoded.triangles,
          };
          feature.bodies = inspected.mesh.bodies;
          if (encoded.truncated) {
            report.warnings = [
              ...report.warnings,
              `Stored mesh truncated to ${encoded.triangles} triangles (document bound).`,
            ];
          }
        }
        features = [feature];
      }
      return {
        document: placeFeatures(document, features, options.target, baseName),
        report,
        featureIds: features.map((feature) => feature.id),
      };
    }),

  /** Insert a saved design as a linked component (reference stays
   * live; version pinning is cad.versioning.pinReference). */
  insertComponent: protectedProcedure
    .input(
      z.object({
        document: designInput,
        designId: z.number().int().positive(),
        name: z.string().trim().min(1).max(200).optional(),
        translation: z.tuple([z.number(), z.number(), z.number()]).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(cadDesigns)
        .where(and(eq(cadDesigns.id, input.designId), eq(cadDesigns.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) return badRequest(`Design ${input.designId} not found in your account`);
      const document = input.document as CadDesign;
      const definitionId = nextImportId('component');
      const name = input.name ?? row.name;
      return {
        document: {
          ...document,
          componentDefinitions: [
            ...(document.componentDefinitions ?? []),
            { id: definitionId, name, externalDesignId: input.designId },
          ],
          components: [
            ...(document.components ?? []),
            {
              id: nextImportId('instance'),
              name,
              definitionId,
              transform: {
                translation: input.translation ?? [0, 0, 0],
                rotation: [0, 0, 0] as [number, number, number],
              },
            },
          ],
        },
        definitionId,
        linkedDesign: { id: row.id, name: row.name },
      };
    }),

  standardParts: protectedProcedure.query(async () => CAD_STANDARD_PARTS),

  insertStandardPart: protectedProcedure
    .input(
      z.object({
        document: designInput.optional(),
        partId: z.string().min(1).max(100),
        size: z.string().min(1).max(20),
        lengthMm: z.number().min(1).max(500).default(20),
        target: z.enum(['new-component', 'new-design', 'features']).default('new-component'),
      }),
    )
    .mutation(async ({ input }) => {
      let generated: ReturnType<typeof standardPartFeatures>;
      try {
        generated = standardPartFeatures(
          input.partId,
          input.size,
          input.lengthMm,
          nextImportId('std'),
        );
      } catch (error) {
        return badRequest(error instanceof Error ? error.message : 'Unknown standard part');
      }
      const document = (input.document as CadDesign | undefined) ?? defaultCadDesign();
      const target = input.target === 'features' ? 'new-body' : input.target;
      return {
        document: placeFeatures(document, generated.features, target, generated.name),
        name: generated.name,
        featureIds: generated.features.map((feature) => feature.id),
      };
    }),
});
