import { bodyMaterial } from '@dockflow/client/lib/cad/body-material';
import { camToolsForDesign } from '@dockflow/client/lib/cad/cam';
import { componentMaterial } from '@dockflow/client/lib/cad/component-material';
import { evaluateAssembly } from '@dockflow/client/lib/cad/evaluate-assembly';
import {
  bodiesTo3mfModel,
  bodiesToGltf,
  bodiesToObj,
  bodiesToPly,
  bodiesToStlAscii,
  bodiesToStlBinary,
  bodiesToUsda,
  bomRows,
  bomToCsv,
  CAD_EXPORT_FORMATS,
  type CadExportBody,
  type CadExportUnit,
  cadExportFormat,
  camToolListCsv,
  exportBodyAppearance,
  parametersTableCsv,
  safeExportFilename,
  sketchesToDxf,
  subdivideMeshToMaxEdge,
} from '@dockflow/client/lib/cad/export';
import { sheetMetalFlatPattern } from '@dockflow/client/lib/cad/sheet-metal-flat-pattern';
import type { CadDesign, CadMassProperties } from '@dockflow/client/lib/cad-types';
import { TRPCError } from '@trpc/server';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { z } from 'zod';
import { assemblyRequest } from './assembly-request';
import { designInput } from './cad-input';
import { cadKernelInstalled } from './cad-kernel-installed';
import { callCadKernel } from './call-cad-kernel';
import { hasAssembly } from './has-assembly';
import { protectedProcedure, t } from './procedure';

/**
 * Export procedures (Fusion parity §1, slice 23; contract
 * .agents/notes/requirements/cad-export.md): one catalogue + unified model export
 * (STEP AP203/AP214/AP242 with names/colours, IGES, STL/3MF/OBJ/
 * glTF/USD/PLY meshes with refinement), selected-instance export,
 * batch per-component ZIP, sketch/flat-pattern DXF, BOM CSV/XLSX,
 * parameters CSV, CAM setup sheet + tool list, simulation report
 * and drawing PDF. Formats without a writer are refused plainly
 * with their status note. Auto-MCP (dockflow_cad_export_*).
 *
 * The factory receives design preparation and the drawing /
 * simulation / CAM runners from cad.ts so parameter resolution,
 * sketch solving and report generation stay single-source.
 */

export interface CadExportDeps {
  prepareDesign: (document: CadDesign) => CadDesign;
  drawingPdf: (
    userId: string,
    document: CadDesign,
    designName: string | undefined,
  ) => Promise<{ filename: string; base64: string }>;
  simulationReport: (
    userId: string,
    document: CadDesign,
    studyId: string,
  ) => Promise<{ pdfBase64: string }>;
  camSetupSheet: (
    userId: string,
    document: CadDesign,
    setupId: string | undefined,
  ) => Promise<{ html: string; setupName: string; toolIds: string[] }>;
}

const MAX_EXPORT_BYTES = 96 * 1024 * 1024;
const MAX_EXPORT_TRIANGLES = 2_000_000;

const optionsInput = z.object({
  unit: z.enum(['mm', 'cm', 'm', 'in']).default('mm'),
  stepSchema: z.enum(['AP203', 'AP214', 'AP242']).default('AP214'),
  stlBinary: z.boolean().default(true),
  /** Kernel tessellation surface deviation, mm. */
  deviationMm: z.number().min(0.001).max(10).default(0.2),
  /** Kernel tessellation normal angle, degrees. */
  angleDegrees: z.number().min(1).max(90).default(28.65),
  /** Post-tessellation max edge length, mm (0 = no subdivision). */
  maxEdgeMm: z.number().min(0).max(1000).default(0),
  /** Selected instance ids (empty/absent = all; `__root__` = root). */
  instanceIds: z.array(z.string().min(1).max(100)).max(500).optional(),
});

type ExportOptions = z.infer<typeof optionsInput>;

function badRequest(message: string): never {
  throw new TRPCError({ code: 'BAD_REQUEST', message });
}

function requireKernel(): void {
  if (!cadKernelInstalled()) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'CAD kernel (OCCT) is not installed on the server yet',
    });
  }
}

async function kernel<T>(request: Record<string, unknown>): Promise<T> {
  requireKernel();
  try {
    return await callCadKernel<T>(request);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'CAD kernel error',
    });
  }
}

interface KernelBody {
  instanceId: string;
  name: string;
  definitionId: string;
  phantom: boolean;
  mesh: { positions: number[]; indices: number[] };
  mass: CadMassProperties;
}

function fileResult(
  filename: string,
  mime: string,
  bytes: Uint8Array,
  report: Record<string, unknown>,
) {
  if (bytes.length > MAX_EXPORT_BYTES) {
    badRequest(
      `Export is ${(bytes.length / 1024 / 1024).toFixed(1)} MB, over the 96 MB cap — increase deviation or select fewer bodies`,
    );
  }
  return { filename, mime, dataBase64: Buffer.from(bytes).toString('base64'), report };
}

const textBytes = (text: string) => new TextEncoder().encode(text);

export function createCadExportRouter(deps: CadExportDeps) {
  /** Selected assembly instances (with export colours), or null for a
   * plain single-body design. Phantom instances export only when
   * explicitly selected. */
  async function selectedInstances(userId: string, document: CadDesign, options: ExportOptions) {
    if (!hasAssembly(document)) return null;
    const { instances } = await assemblyRequest(userId, document, deps.prepareDesign);
    const selected = options.instanceIds?.length ? new Set(options.instanceIds) : null;
    const filtered = instances.filter((instance) =>
      selected ? selected.has(instance.instanceId) : !instance.phantom,
    );
    if (filtered.length === 0) badRequest('Export selection contains no bodies');
    return filtered.map((instance) => ({
      ...instance,
      color: exportBodyAppearance(document, instance.instanceId).color,
    }));
  }

  async function exportBodies(
    userId: string,
    document: CadDesign,
    designName: string,
    options: ExportOptions,
  ): Promise<{ bodies: CadExportBody[]; warnings: string[] }> {
    const instances = await selectedInstances(userId, document, options);
    if (!instances && options.instanceIds?.length && !options.instanceIds.includes('__root__')) {
      badRequest('Export selection contains no bodies');
    }
    const result = await kernel<{ bodies: KernelBody[] }>(
      instances
        ? {
            op: 'exportBodies',
            instances,
            deflectionMm: options.deviationMm,
            angleDegrees: options.angleDegrees,
          }
        : {
            op: 'exportBodies',
            design: deps.prepareDesign(document),
            name: designName,
            deflectionMm: options.deviationMm,
            angleDegrees: options.angleDegrees,
          },
    );
    const warnings: string[] = [];
    let triangles = 0;
    const bodies = result.bodies.map((body): CadExportBody => {
      const appearance = exportBodyAppearance(document, body.instanceId);
      const material =
        body.instanceId === '__root__'
          ? bodyMaterial(document)
          : componentMaterial(document, body.instanceId);
      let { positions, indices } = body.mesh;
      if (options.maxEdgeMm > 0) {
        const refined = subdivideMeshToMaxEdge(positions, indices, options.maxEdgeMm);
        positions = refined.positions;
        indices = refined.indices;
        if (refined.capped) {
          warnings.push(
            `${body.name}: max-edge subdivision hit the triangle cap; some edges stay longer than ${options.maxEdgeMm} mm`,
          );
        }
      }
      triangles += indices.length / 3;
      return {
        id: body.instanceId,
        definitionId: body.definitionId,
        name: body.name,
        ...appearance,
        materialId: material?.id ?? null,
        materialName: material?.name ?? null,
        positions,
        indices,
        mass: body.mass,
      };
    });
    if (triangles > MAX_EXPORT_TRIANGLES) {
      badRequest(
        `Export tessellation is ${Math.round(triangles)} triangles, over the ${MAX_EXPORT_TRIANGLES} cap — increase deviation/angle`,
      );
    }
    return { bodies, warnings };
  }

  function bodyReport(bodies: CadExportBody[], warnings: string[]) {
    return {
      bodies: bodies.map((body) => ({
        id: body.id,
        name: body.name,
        triangles: body.indices.length / 3,
        volumeMm3: body.mass.volume,
        material: body.materialName,
        color: body.color,
      })),
      triangles: bodies.reduce((sum, body) => sum + body.indices.length / 3, 0),
      volumeMm3: bodies.reduce((sum, body) => sum + Math.abs(body.mass.volume), 0),
      warnings,
    };
  }

  /** One model file in any working solid/mesh format. */
  async function exportModel(
    userId: string,
    document: CadDesign,
    designName: string,
    formatId: string,
    options: ExportOptions,
  ) {
    const format = cadExportFormat(formatId);
    if (!format) badRequest(`Unknown export format ${formatId}`);
    if (format.kind === 'status') {
      badRequest(`${format.label} export is not available: ${format.statusNote}`);
    }
    if (format.id === 'step' || format.id === 'iges') {
      const instances = await selectedInstances(userId, document, options);
      const appearance = exportBodyAppearance(document, '__root__');
      const result = await kernel<{ dataBase64: string; mass: CadMassProperties }>(
        instances
          ? format.id === 'step'
            ? {
                op: 'exportAssemblyStep',
                instances,
                schema: options.stepSchema,
                name: designName,
              }
            : { op: 'exportIges', instances }
          : format.id === 'step'
            ? {
                op: 'exportStep',
                design: deps.prepareDesign(document),
                schema: options.stepSchema,
                name: designName,
                color: appearance.color,
              }
            : { op: 'exportIges', design: deps.prepareDesign(document) },
      );
      const bytes = new Uint8Array(Buffer.from(result.dataBase64, 'base64'));
      return fileResult(
        safeExportFilename(designName, format.extension),
        format.id === 'step' ? 'model/step' : 'model/iges',
        bytes,
        {
          bodies: instances?.map((instance) => ({
            id: instance.instanceId,
            name: instance.name,
          })) ?? [{ id: '__root__', name: designName }],
          volumeMm3: Math.abs(result.mass.volume),
          schema: format.id === 'step' ? options.stepSchema : undefined,
          warnings: [],
        },
      );
    }
    if (!format.mesh) {
      badRequest(`${format.label} exports through its own procedure, not export.model`);
    }
    const { bodies, warnings } = await exportBodies(userId, document, designName, options);
    const unit: CadExportUnit = options.unit;
    const report = bodyReport(bodies, warnings);
    switch (format.id) {
      case 'stl':
        return fileResult(
          safeExportFilename(designName, 'stl'),
          'model/stl',
          options.stlBinary
            ? bodiesToStlBinary(bodies, unit)
            : textBytes(bodiesToStlAscii(bodies, unit, designName)),
          report,
        );
      case 'obj': {
        const mtlName = safeExportFilename(designName, 'mtl');
        const { obj, mtl } = bodiesToObj(bodies, unit, mtlName);
        const zip = new JSZip();
        zip.file(safeExportFilename(designName, 'obj'), obj);
        zip.file(mtlName, mtl);
        return fileResult(
          safeExportFilename(designName, 'zip'),
          'application/zip',
          await zip.generateAsync({ type: 'uint8array' }),
          { ...report, note: 'ZIP containing the OBJ and its MTL material file' },
        );
      }
      case '3mf': {
        const zip = new JSZip();
        zip.file(
          '[Content_Types].xml',
          '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>\n',
        );
        zip.file(
          '_rels/.rels',
          '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>\n',
        );
        zip.file('3D/3dmodel.model', bodiesTo3mfModel(bodies, unit));
        return fileResult(
          safeExportFilename(designName, '3mf'),
          'model/3mf',
          await zip.generateAsync({ type: 'uint8array' }),
          report,
        );
      }
      case 'gltf':
        return fileResult(
          safeExportFilename(designName, 'gltf'),
          'model/gltf+json',
          textBytes(bodiesToGltf(bodies, unit)),
          report,
        );
      case 'usd':
        return fileResult(
          safeExportFilename(designName, 'usda'),
          'model/vnd.usda',
          textBytes(bodiesToUsda(bodies, unit)),
          report,
        );
      case 'ply':
        return fileResult(
          safeExportFilename(designName, 'ply'),
          'model/ply',
          textBytes(bodiesToPly(bodies, unit)),
          report,
        );
      default:
        return badRequest(`Unknown export format ${formatId}`);
    }
  }

  const modelInput = z.object({
    document: designInput,
    designName: z.string().trim().min(1).max(200).default('Dockflow CAD'),
    format: z.string().min(1).max(50),
    options: optionsInput.prefault({}),
  });

  return t.router({
    catalogue: protectedProcedure.query(async () => ({
      formats: CAD_EXPORT_FORMATS,
      kernelAvailable: cadKernelInstalled(),
    })),
    model: protectedProcedure
      .input(modelInput)
      .mutation(async ({ ctx, input }) =>
        exportModel(
          ctx.session.user.id,
          input.document as CadDesign,
          input.designName,
          input.format,
          input.options,
        ),
      ),
    /** Each selected component as a separate file in one ZIP. */
    batch: protectedProcedure.input(modelInput).mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const format = cadExportFormat(input.format);
      if (!format) badRequest(`Unknown export format ${input.format}`);
      if (format.kind === 'status') {
        badRequest(`${format.label} export is not available: ${format.statusNote}`);
      }
      if (!format.selectable) {
        badRequest(`${format.label} does not support per-component batch export`);
      }
      const instances = await selectedInstances(ctx.session.user.id, document, input.options);
      const zip = new JSZip();
      const files: string[] = [];
      const usedNames = new Set<string>();
      const uniqueName = (name: string, extension: string) => {
        let candidate = safeExportFilename(name, extension);
        let suffix = 2;
        while (usedNames.has(candidate)) {
          candidate = safeExportFilename(`${name}-${suffix++}`, extension);
        }
        usedNames.add(candidate);
        return candidate;
      };
      if (!instances) {
        const single = await exportModel(
          ctx.session.user.id,
          document,
          input.designName,
          input.format,
          input.options,
        );
        zip.file(single.filename, Buffer.from(single.dataBase64, 'base64'));
        files.push(single.filename);
      } else {
        for (const instance of instances) {
          const single = await exportModel(
            ctx.session.user.id,
            document,
            instance.name,
            input.format,
            { ...input.options, instanceIds: [instance.instanceId] },
          );
          const filename = uniqueName(
            instance.name,
            single.filename.split('.').pop() ?? format.extension,
          );
          zip.file(filename, Buffer.from(single.dataBase64, 'base64'));
          files.push(filename);
        }
      }
      return fileResult(
        safeExportFilename(`${input.designName}-components`, 'zip'),
        'application/zip',
        await zip.generateAsync({ type: 'uint8array' }),
        { files, format: format.id, warnings: [] },
      );
    }),
    sketchDxf: protectedProcedure
      .input(
        z.object({
          document: designInput,
          designName: z.string().trim().min(1).max(200).default('Dockflow CAD'),
          unit: z.enum(['mm', 'cm', 'm', 'in']).default('mm'),
          sketchIds: z.array(z.string().min(1).max(100)).max(500).optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const document = deps.prepareDesign(input.document as CadDesign);
        const sketches = document.features.filter(
          (feature) =>
            feature.kind === 'sketch' &&
            (!input.sketchIds?.length || input.sketchIds.includes(feature.id)),
        );
        if (sketches.length === 0) badRequest('Design has no sketch to export');
        const result = sketchesToDxf(
          sketches.filter((feature) => feature.kind === 'sketch'),
          input.unit,
        );
        return fileResult(
          safeExportFilename(`${input.designName}-sketch`, 'dxf'),
          'application/dxf',
          textBytes(result.dxf),
          { entities: result.entities, layers: result.layers, unit: input.unit, warnings: [] },
        );
      }),
    flatPattern: protectedProcedure
      .input(
        z.object({
          document: designInput,
          designName: z.string().trim().min(1).max(200).default('Dockflow CAD'),
        }),
      )
      .mutation(async ({ input }) => {
        try {
          const pattern = sheetMetalFlatPattern(deps.prepareDesign(input.document as CadDesign));
          return {
            ...fileResult(
              safeExportFilename(`${input.designName}-flat-pattern`, 'dxf'),
              'application/dxf',
              textBytes(pattern.dxf),
              {
                extents: pattern.extents,
                bends: pattern.bends.length,
                areaMm2: pattern.area,
                massGrams: pattern.massGrams,
                warnings: pattern.warnings,
              },
            ),
            bendTableCsv: pattern.bendTableCsv,
          };
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          return badRequest(error instanceof Error ? error.message : 'flat pattern failed');
        }
      }),
    bom: protectedProcedure
      .input(
        z.object({
          document: designInput,
          designName: z.string().trim().min(1).max(200).default('Dockflow CAD'),
          format: z.enum(['csv', 'xlsx']).default('csv'),
          options: optionsInput.prefault({}),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const document = input.document as CadDesign;
        const { bodies, warnings } = await exportBodies(
          ctx.session.user.id,
          document,
          input.designName,
          input.options,
        );
        const evaluation = hasAssembly(document)
          ? evaluateAssembly(deps.prepareDesign(document))
          : null;
        const rows = bomRows(document, evaluation, bodies);
        const report = { rows, warnings };
        if (input.format === 'csv') {
          return fileResult(
            safeExportFilename(`${input.designName}-bom`, 'csv'),
            'text/csv',
            textBytes(bomToCsv(rows)),
            report,
          );
        }
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('BOM');
        sheet.columns = [
          { header: 'Item', key: 'item', width: 8 },
          { header: 'Part number', key: 'partNumber', width: 18 },
          { header: 'Name', key: 'name', width: 32 },
          { header: 'Quantity', key: 'quantity', width: 12 },
          { header: 'Material', key: 'material', width: 24 },
          { header: 'Volume each (mm³)', key: 'volume', width: 18 },
          { header: 'Mass each (g)', key: 'massEach', width: 16 },
          { header: 'Mass total (g)', key: 'massTotal', width: 16 },
        ];
        for (const row of rows) {
          sheet.addRow({
            item: row.item,
            partNumber: row.partNumber,
            name: row.name,
            quantity: row.quantity,
            material: row.material,
            volume: Number(row.volumeEachMm3.toFixed(3)),
            massEach: row.massEachGrams === null ? null : Number(row.massEachGrams.toFixed(3)),
            massTotal: row.massTotalGrams === null ? null : Number(row.massTotalGrams.toFixed(3)),
          });
        }
        sheet.getRow(1).font = { bold: true };
        const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
        return fileResult(
          safeExportFilename(`${input.designName}-bom`, 'xlsx'),
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          bytes,
          report,
        );
      }),
    parameters: protectedProcedure
      .input(
        z.object({
          document: designInput,
          designName: z.string().trim().min(1).max(200).default('Dockflow CAD'),
        }),
      )
      .mutation(async ({ input }) => {
        const csv = parametersTableCsv(input.document as CadDesign);
        return fileResult(
          safeExportFilename(`${input.designName}-parameters`, 'csv'),
          'text/csv',
          textBytes(csv),
          { rows: csv.trimEnd().split('\n').length - 1, warnings: [] },
        );
      }),
    camSetupSheet: protectedProcedure
      .input(
        z.object({
          document: designInput,
          designName: z.string().trim().min(1).max(200).default('Dockflow CAD'),
          setupId: z.string().min(1).max(100).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const document = input.document as CadDesign;
        const sheet = await deps.camSetupSheet(ctx.session.user.id, document, input.setupId);
        const tools = camToolsForDesign(document).filter((tool) => sheet.toolIds.includes(tool.id));
        return {
          ...fileResult(
            safeExportFilename(`${input.designName}-${sheet.setupName}-setup-sheet`, 'html'),
            'text/html',
            textBytes(sheet.html),
            { setup: sheet.setupName, tools: tools.length, warnings: [] },
          ),
          toolListCsv: camToolListCsv(tools),
        };
      }),
    simulationReport: protectedProcedure
      .input(
        z.object({
          document: designInput,
          designName: z.string().trim().min(1).max(200).default('Dockflow CAD'),
          studyId: z.string().min(1).max(100).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const document = input.document as CadDesign;
        const studyId = input.studyId ?? document.simulationStudies?.[0]?.id;
        if (!studyId) badRequest('Design has no simulation study to report');
        const result = await deps.simulationReport(ctx.session.user.id, document, studyId);
        return fileResult(
          safeExportFilename(`${input.designName}-simulation-report`, 'pdf'),
          'application/pdf',
          new Uint8Array(Buffer.from(result.pdfBase64, 'base64')),
          { studyId, warnings: [] },
        );
      }),
    drawingPdf: protectedProcedure
      .input(
        z.object({
          document: designInput,
          designName: z.string().trim().min(1).max(200).default('Dockflow CAD'),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const result = await deps.drawingPdf(
          ctx.session.user.id,
          input.document as CadDesign,
          input.designName,
        );
        return fileResult(
          result.filename,
          'application/pdf',
          new Uint8Array(Buffer.from(result.base64, 'base64')),
          { warnings: [] },
        );
      }),
  });
}
