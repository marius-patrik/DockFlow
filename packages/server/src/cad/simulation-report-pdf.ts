import type { CadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import { findStudy } from './find-study';
import { runStudy } from './run-study';

/** Simulation report PDF (§1/§11), shared by the procedure + export. */
export async function simulationReportPdf(userId: string, document: CadDesign, studyId: string) {
  const study = findStudy(document, studyId);
  const result = await runStudy(userId, document, study);
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const lines = [
    `Simulation report: ${study.name}`,
    `Type: ${study.type}  Material: ${result.materialId}`,
    `Mesh: ${result.mesh.elements} elements, ${result.mesh.nodes} nodes`,
    `Max von Mises: ${result.maxVonMisesMpa?.toFixed(2) ?? '-'} MPa`,
    `Max displacement: ${result.maxDisplacementMm?.toFixed(4) ?? '-'} mm`,
    `Min safety factor: ${result.minSafetyFactor?.toFixed(2) ?? '-'}`,
    `Reactions (N): ${result.reactionsN?.map((v) => v.toFixed(1)).join(', ') ?? '-'}`,
    `Max temperature: ${result.maxTemperatureC?.toFixed(1) ?? '-'} C`,
    `Modal frequencies (Hz): ${result.modalFrequenciesHz?.map((v) => v.toFixed(1)).join(', ') ?? '-'}`,
    `Buckling load factor: ${result.bucklingLoadFactor?.toFixed(3) ?? '-'}`,
    ...result.warnings.map((warning) => `Warning: ${warning}`),
  ];
  lines.forEach((line, index) => {
    page.drawText(line.slice(0, 110), {
      x: 48,
      y: 790 - index * 22,
      size: index === 0 ? 16 : 11,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
  });
  const bytes = await pdf.save();
  return { pdfBase64: Buffer.from(bytes).toString('base64'), result };
}
