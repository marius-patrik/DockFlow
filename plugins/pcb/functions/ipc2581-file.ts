import { type Board, padPosition } from './board';
import { boardBounds } from './board-bounds';
import { boardFingerprint } from './board-fingerprint';
import { bomFile } from './bom-file';
import type { OutputFile } from './manufacturing';
import { esc } from './manufacturing-outputs-esc';
import { f3 } from './manufacturing-outputs-f3';
import type { Schematic } from './schematic';

/** IPC-2581C XML: stackup, layers, components, nets, BOM (design subset). */
export function ipc2581File(
  board: Board,
  schematic?: Schematic,
  projectName = 'dockflow',
): OutputFile {
  const bounds = boardBounds(board);
  const layers = board.layers
    .map(
      (layer) =>
        `    <Layer name="${esc(layer.name)}" layerFunction="${layer.name.endsWith('.Cu') ? 'CONDUCTOR' : 'OTHER'}" side="${layer.name.startsWith('B.') ? 'BOTTOM' : 'TOP'}"/>`,
    )
    .join('\n');
  const components = board.footprints
    .filter((fp) => !fp.reference.startsWith('#'))
    .map(
      (fp) =>
        `    <Component refDes="${esc(fp.reference)}" packageRef="${esc(fp.libId)}" layerRef="${fp.layer}" x="${f3(fp.x)}" y="${f3(-fp.y)}" rotation="${fp.angle}"><Value>${esc(fp.value)}</Value></Component>`,
    )
    .join('\n');
  const nets = board.nets
    .filter((net) => net.id !== 0)
    .map((net) => {
      const pins = board.footprints.flatMap((fp) =>
        fp.pads
          .filter((pad) => pad.netId === net.id)
          .map((pad) => {
            const [x, y] = padPosition(fp, pad);
            return `      <PinRef componentRef="${esc(fp.reference)}" pin="${esc(pad.number)}" x="${f3(x)}" y="${f3(-y)}"/>`;
          }),
      );
      return `    <Net name="${esc(net.name)}">\n${pins.join('\n')}\n    </Net>`;
    })
    .join('\n');
  const bom = schematic
    ? bomFile(schematic)
        .content.trim()
        .split('\n')
        .slice(1)
        .map((row) => `    <BomItem>${esc(row)}</BomItem>`)
        .join('\n')
    : '';
  const content = `<?xml version="1.0" encoding="UTF-8"?>
<IPC-2581 revision="C" xmlns="http://webstds.ipc.org/2581">
  <Content roleRef="owner">
    <FunctionMode mode="FABRICATION"/>
    <StepRef name="${esc(projectName)}"/>
  </Content>
  <Ecad>
    <CadHeader units="MILLIMETER"><Spec name="Dockflow" value="1.0"/></CadHeader>
    <CadData>
      <Step name="${esc(projectName)}">
        <Profile><Polygon><PolyBegin x="0" y="0"/><PolyStepSegment x="${f3(bounds.width)}" y="0"/><PolyStepSegment x="${f3(bounds.width)}" y="${f3(bounds.height)}"/><PolyStepSegment x="0" y="${f3(bounds.height)}"/></Polygon></Profile>
        <Datum x="0" y="0"/>
${layers}
        <Stackup name="stackup" overallThickness="${board.thickness}"/>
${components}
${nets}
      </Step>
    </CadData>
  </Ecad>
  <Bom name="${esc(projectName)}">
${bom}
  </Bom>
  <HistoryRecord number="1" origination="${new Date().toISOString()}" software="Dockflow" lastChange="${boardFingerprint(board)}"/>
</IPC-2581>
`;
  return { filename: `${projectName}.xml`, content };
}
