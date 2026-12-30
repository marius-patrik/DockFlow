import type { CadCamResult, CadCamSetup, CadCamSimulation, CadDesign } from '../cad-types';
import { CAM_MACHINES, camToolsForDesign } from './cam';

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function camSetupSheet(input: {
  design: CadDesign;
  setup: CadCamSetup;
  result: CadCamResult;
  simulation?: CadCamSimulation | null;
}): string {
  const tools = camToolsForDesign(input.design);
  const machineDef = CAM_MACHINES.find((m) => m.id === input.setup.machineId) ?? CAM_MACHINES[0];
  const stock = input.result.stockBounds;
  const size = [0, 1, 2]
    .map((axis) => ((stock.max[axis] ?? 0) - (stock.min[axis] ?? 0)).toFixed(1))
    .join(' × ');
  const usedTools = [...new Map(input.result.operations.map((op) => [op.toolId, op])).values()];
  const toolRows = usedTools
    .map((op) => {
      const toolDef = tools.find((t) => t.id === op.toolId);
      return `<tr><td>T${op.toolNumber}</td><td>${escapeHtml(op.toolName)}</td><td>${toolDef?.diameterMm ?? '-'} mm</td><td>${toolDef?.flutes ?? '-'}</td><td>${toolDef?.stickOutMm ?? '-'} mm</td></tr>`;
    })
    .join('');
  const opRows = input.result.operations
    .map(
      (op) =>
        `<tr><td>${escapeHtml(op.name)}</td><td>${op.kind}</td><td>T${op.toolNumber}</td><td>${op.spindleRpm} rpm</td><td>${op.feedMmMin} mm/min</td><td>${(op.timeSeconds / 60).toFixed(2)} min</td></tr>`,
    )
    .join('');
  const sim = input.simulation
    ? `<p>Stock removed: ${(input.simulation.removedVolumeMm3 / 1000).toFixed(2)} cm³ (${((1 - input.simulation.remainingFraction) * 100).toFixed(1)}%). Gouge cells: ${input.simulation.gougeCells}. Holder collisions: ${input.simulation.holderCollisions}.</p>`
    : '';
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Setup sheet - ${escapeHtml(input.setup.name)}</title>
<style>body{font-family:system-ui,sans-serif;margin:2rem;color:#111}table{border-collapse:collapse;margin:1rem 0}td,th{border:1px solid #ccc;padding:4px 10px;text-align:left}</style></head>
<body><h1>Setup sheet: ${escapeHtml(input.setup.name)}</h1>
<p>Machine: ${escapeHtml(machineDef.name)} (${machineDef.axes}-axis, ${machineDef.postId} post) · Material: ${escapeHtml(input.setup.materialId)} · Stock: ${size} mm (${input.setup.stock.kind}) · WCS origin: ${input.setup.wcs.originMm.join(', ')} · Fixture: ${escapeHtml(input.setup.fixtureName ?? '-')}</p>
<p>Total machining time: ${(input.result.totalTimeSeconds / 60).toFixed(2)} min · Tool changes: ${input.result.toolChanges}</p>
${sim}
<h2>Tools</h2><table><tr><th>Tool</th><th>Name</th><th>Diameter</th><th>Flutes</th><th>Stick-out</th></tr>${toolRows}</table>
<h2>Operations</h2><table><tr><th>Name</th><th>Type</th><th>Tool</th><th>Spindle</th><th>Feed</th><th>Time</th></tr>${opRows}</table>
</body></html>`;
}
