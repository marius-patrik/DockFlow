/**
 * Manufacturing outputs completion (slice 15, docs/plans/kicad-editor.md
 * §9): fab preset packs, IPC-2581, ODB++ archive structure, per-layer
 * vector plots (SVG/DXF/HPGL/PostScript/PDF), assembly + fabrication
 * drawings, named job sets, variant bundles with DNP reports, and the
 * interactive HTML BOM. Pure functions over the board/schematic models;
 * the server zips and downloads through `kicad.output.*` (auto-MCP).
 */
import { type Board, netName, padPosition } from './board';
import {
  boardBounds,
  boardFingerprint,
  bomFile,
  fabricationBundle,
  type OutputFile,
  plotDrill,
  plotGerbers,
  positionFile,
  preflight,
} from './manufacturing';
import { assemblyDrawing, fabricationDrawing, plotLayer } from './manufacturing-plots';
import type { Schematic } from './schematic';

export {
  assemblyDrawing,
  fabricationDrawing,
  type PlotFormat,
  type PlotOptions,
  pdfFromDrawItems,
  plotLayer,
  plotLayerDxf,
  plotLayerHpgl,
  plotLayerPdf,
  plotLayerPostScript,
  plotLayerSvg,
} from './manufacturing-plots';

const esc = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const f3 = (value: number) => Number(value.toFixed(3)).toString();

// --- Fab preset packs ---------------------------------------------------------
export type FabPresetId = 'kicad' | 'jlcpcb' | 'pcbway' | 'aisler' | 'eurocircuits';
export interface FabPreset {
  id: FabPresetId;
  name: string;
  description: string;
  /** Gerber extension per KiCad layer suffix. */
  extensions: Record<string, string>;
  drillName: string;
  positionName: string;
  separateDrill: boolean;
}
export const FAB_PRESETS: FabPreset[] = [
  {
    id: 'kicad',
    name: 'KiCad default',
    description: 'KiCad naming: <project>-<layer>.gbr, PTH/NPTH drill.',
    extensions: {},
    drillName: '{project}-PTH.drl',
    positionName: 'positions.csv',
    separateDrill: true,
  },
  {
    id: 'jlcpcb',
    name: 'JLCPCB',
    description:
      'Protel-style extensions (.GTL/.GBL/.GTS/.GBS/.GTO/.GBO/.GTP/.GBP/.GKO), combined drill.',
    extensions: {
      F_Cu: 'GTL',
      B_Cu: 'GBL',
      F_Mask: 'GTS',
      B_Mask: 'GBS',
      F_Silkscreen: 'GTO',
      B_Silkscreen: 'GBO',
      F_Paste: 'GTP',
      B_Paste: 'GBP',
      Edge_Cuts: 'GKO',
    },
    drillName: '{project}.DRL',
    positionName: '{project}-pos.csv',
    separateDrill: false,
  },
  {
    id: 'pcbway',
    name: 'PCBWay',
    description: 'Protel-style extensions, separate PTH/NPTH drill.',
    extensions: {
      F_Cu: 'GTL',
      B_Cu: 'GBL',
      F_Mask: 'GTS',
      B_Mask: 'GBS',
      F_Silkscreen: 'GTO',
      B_Silkscreen: 'GBO',
      F_Paste: 'GTP',
      B_Paste: 'GBP',
      Edge_Cuts: 'GML',
    },
    drillName: '{project}-PTH.drl',
    positionName: 'positions.csv',
    separateDrill: true,
  },
  {
    id: 'aisler',
    name: 'Aisler',
    description: 'KiCad naming with combined drill, ready for Aisler upload.',
    extensions: {},
    drillName: '{project}.drl',
    positionName: 'positions.csv',
    separateDrill: false,
  },
  {
    id: 'eurocircuits',
    name: 'Eurocircuits',
    description: 'Eurocircuits layer codes (.top/.bot/.smt/.smb/.sst/.ssb/.outline).',
    extensions: {
      F_Cu: 'top',
      B_Cu: 'bot',
      F_Mask: 'smt',
      B_Mask: 'smb',
      F_Silkscreen: 'sst',
      B_Silkscreen: 'ssb',
      F_Paste: 'spt',
      B_Paste: 'spb',
      Edge_Cuts: 'outline',
    },
    drillName: '{project}.drd',
    positionName: 'positions.csv',
    separateDrill: false,
  },
];
export const fabPresetById = (id: FabPresetId) =>
  FAB_PRESETS.find((preset) => preset.id === id) ?? (FAB_PRESETS[0] as FabPreset);

/** Fabrication bundle renamed to a fab house's expected file names. */
export function fabBundle(
  board: Board,
  presetId: FabPresetId,
  projectName = 'dockflow',
): OutputFile[] {
  const preset = fabPresetById(presetId);
  const gerbers = plotGerbers(board, { projectName, apertureMacros: true }).map((file) => {
    const suffix = Object.keys(preset.extensions).find((key) =>
      file.filename.endsWith(`-${key}.gbr`),
    );
    return suffix ? { ...file, filename: `${projectName}.${preset.extensions[suffix]}` } : file;
  });
  const drill = plotDrill(board, { projectName, separate: preset.separateDrill }).map(
    (file, index) => ({
      ...file,
      filename: preset.separateDrill
        ? file.filename
        : preset.drillName.replace('{project}', projectName),
      ...(index > 0 && !preset.separateDrill ? { filename: file.filename } : {}),
    }),
  );
  const position = positionFile(board);
  return [
    ...gerbers,
    ...drill,
    { ...position, filename: preset.positionName.replace('{project}', projectName) },
  ];
}

// --- IPC-2581 -----------------------------------------------------------------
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

// --- ODB++ --------------------------------------------------------------------
/** ODB++ archive structure as path/content files (server zips to .tgz/.zip). */
export function odbPlusFiles(board: Board, projectName = 'dockflow'): OutputFile[] {
  const bounds = boardBounds(board);
  const layerDir = (name: string) => `steps/pcb/layers/${name.toLowerCase().replaceAll('.', '_')}`;
  const features = (layer: string) => {
    const lines = [`# ODB++ features ${layer}`, 'UNITS=MM'];
    for (const track of board.tracks.filter((t) => t.layer === layer)) {
      lines.push(
        `L ${f3(track.start[0])} ${f3(-track.start[1])} ${f3(track.end[0])} ${f3(-track.end[1])} ${f3(track.width)} P 0`,
      );
    }
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        if (pad.type !== 'thru_hole' && fp.layer !== layer) continue;
        const [x, y] = padPosition(fp, pad);
        lines.push(`P ${f3(x)} ${f3(-y)} ${f3(pad.width)} P 0`);
      }
    }
    for (const via of board.vias) lines.push(`P ${f3(via.x)} ${f3(-via.y)} ${f3(via.size)} P 0`);
    return `${lines.join('\n')}\n`;
  };
  const matrix = board.layers
    .map(
      (layer, index) =>
        `LAYER {\n  ROW=${index + 1}\n  CONTEXT=BOARD\n  TYPE=${layer.name.endsWith('.Cu') ? 'SIGNAL' : 'DOCUMENT'}\n  NAME=${layer.name.toLowerCase().replaceAll('.', '_')}\n}`,
    )
    .join('\n');
  const components = board.footprints
    .filter((fp) => !fp.reference.startsWith('#'))
    .map(
      (fp) =>
        `CMP ${fp.layer === 'B.Cu' ? 'B' : 'T'} ${f3(fp.x)} ${f3(-fp.y)} ${fp.angle} ${fp.reference} ${fp.value} ${fp.libId}`,
    )
    .join('\n');
  const netlist = board.nets
    .filter((net) => net.id !== 0)
    .map((net) => {
      const pins = board.footprints.flatMap((fp) =>
        fp.pads.filter((pad) => pad.netId === net.id).map((pad) => `${fp.reference}.${pad.number}`),
      );
      return `${net.name} ${pins.join(' ')}`;
    })
    .join('\n');
  return [
    { filename: 'misc/info', content: `JOB_NAME=${projectName}\nUNITS=MM\nGENERATOR=Dockflow\n` },
    { filename: 'matrix/matrix', content: `${matrix}\n` },
    {
      filename: 'steps/pcb/stephdr',
      content: `X_DATUM=0\nY_DATUM=0\nX_SIZE=${f3(bounds.width)}\nY_SIZE=${f3(bounds.height)}\nTHICKNESS=${board.thickness}\n`,
    },
    ...['F.Cu', 'B.Cu', 'F.Mask', 'B.Mask', 'F.SilkS', 'B.SilkS', 'Edge.Cuts'].map((layer) => ({
      filename: `${layerDir(layer)}/features`,
      content: features(layer),
    })),
    { filename: 'steps/pcb/components', content: `${components}\n` },
    { filename: 'steps/pcb/netlist/cadnet', content: `${netlist}\n` },
    {
      filename: 'steps/pcb/profile',
      content: `S P 0\nOS ${f3(bounds.minX)} ${f3(-bounds.minY)}\nOS ${f3(bounds.minX + bounds.width)} ${f3(-bounds.minY)}\nOS ${f3(bounds.minX + bounds.width)} ${f3(-(bounds.minY + bounds.height))}\nOS ${f3(bounds.minX)} ${f3(-(bounds.minY + bounds.height))}\nOE\nSE\n`,
    },
  ];
}

// --- Interactive HTML BOM -------------------------------------------------------
export function interactiveBomHtml(board: Board, schematic?: Schematic): OutputFile {
  const rows = board.footprints
    .filter((fp) => !fp.reference.startsWith('#'))
    .sort((a, b) => a.reference.localeCompare(b.reference, undefined, { numeric: true }))
    .map(
      (fp) =>
        `<tr data-ref="${esc(fp.reference)}"><td>${esc(fp.reference)}</td><td>${esc(fp.value)}</td><td>${esc(fp.libId)}</td><td>${fp.layer === 'B.Cu' ? 'bottom' : 'top'}</td></tr>`,
    )
    .join('\n');
  const rects = board.footprints
    .filter((fp) => !fp.reference.startsWith('#'))
    .map(
      (fp) =>
        `<rect id="fp-${esc(fp.reference)}" x="${f3(fp.x - fp.courtyardWidth / 2)}" y="${f3(fp.y - fp.courtyardHeight / 2)}" width="${f3(fp.courtyardWidth)}" height="${f3(fp.courtyardHeight)}" fill="none" stroke="#888"><title>${esc(fp.reference)} ${esc(fp.value)}</title></rect>`,
    )
    .join('\n');
  const bounds = boardBounds(board);
  const bom = schematic ? `<pre>${esc(bomFile(schematic).content)}</pre>` : '';
  return {
    filename: 'ibom.html',
    content: `<!doctype html><html><head><meta charset="utf-8"><title>Interactive BOM</title><style>body{font-family:sans-serif}tr:hover{background:#ffe9a8}.hl{stroke:red;stroke-width:.4}</style></head><body>
<h1>Interactive BOM</h1>
<svg viewBox="${f3(bounds.minX - 2)} ${f3(bounds.minY - 2)} ${f3(bounds.width + 4)} ${f3(bounds.height + 4)}" width="640">${rects}</svg>
<table><thead><tr><th>Ref</th><th>Value</th><th>Footprint</th><th>Side</th></tr></thead><tbody>
${rows}
</tbody></table>
${bom}
<script>document.querySelectorAll('tr[data-ref]').forEach(function(r){r.addEventListener('mouseenter',function(){var el=document.getElementById('fp-'+r.dataset.ref);if(el)el.classList.add('hl')});r.addEventListener('mouseleave',function(){var el=document.getElementById('fp-'+r.dataset.ref);if(el)el.classList.remove('hl')})});</script>
</body></html>
`,
  };
}

// --- Job sets + variant bundles -------------------------------------------------
export type JobKind =
  'fab' | 'assembly' | 'drawings' | 'ipc2581' | 'odb' | 'plots' | 'bom' | 'ibom';
export interface OutputJob {
  name: string;
  kinds: JobKind[];
  preset?: FabPresetId | undefined;
  directory?: string | undefined;
}
export const BUILTIN_JOBS: OutputJob[] = [
  { name: 'Fabrication (JLCPCB)', kinds: ['fab'], preset: 'jlcpcb', directory: 'fab' },
  { name: 'Fabrication (KiCad)', kinds: ['fab'], preset: 'kicad', directory: 'fab' },
  { name: 'Assembly', kinds: ['assembly', 'bom', 'ibom'], directory: 'assembly' },
  {
    name: 'Full release',
    kinds: ['fab', 'assembly', 'drawings', 'ipc2581', 'odb', 'plots', 'bom', 'ibom'],
    preset: 'jlcpcb',
    directory: 'release',
  },
];
export interface JobResult {
  name: string;
  files: OutputFile[];
  fingerprint: string;
  preflight: ReturnType<typeof preflight>;
  manifest: string;
}
export function runOutputJob(
  board: Board,
  schematic: Schematic | undefined,
  job: OutputJob,
  options: {
    projectName?: string | undefined;
    variant?: string | undefined;
    dnpReferences?: string[] | undefined;
  } = {},
): JobResult {
  const project = options.projectName ?? 'dockflow';
  const dnp = options.dnpReferences ?? [];
  const files: OutputFile[] = [];
  for (const kind of job.kinds) {
    if (kind === 'fab') files.push(...fabBundle(board, job.preset ?? 'kicad', project));
    else if (kind === 'assembly') {
      files.push(
        assemblyDrawing(board, 'top', 'svg', dnp),
        assemblyDrawing(board, 'bottom', 'svg', dnp),
        assemblyDrawing(board, 'top', 'pdf', dnp),
        positionFile(board, { dnpReferences: dnp, variant: options.variant }),
      );
    } else if (kind === 'drawings') {
      files.push(fabricationDrawing(board, 'svg'), fabricationDrawing(board, 'pdf'));
    } else if (kind === 'ipc2581') files.push(ipc2581File(board, schematic, project));
    else if (kind === 'odb') files.push(...odbPlusFiles(board, project));
    else if (kind === 'plots') {
      for (const layer of ['F.Cu', 'B.Cu', 'F.SilkS', 'B.SilkS', 'Edge.Cuts']) {
        files.push(plotLayer(board, layer, 'svg'), plotLayer(board, layer, 'pdf'));
      }
    } else if (kind === 'bom' && schematic) files.push(bomFile(schematic));
    else if (kind === 'ibom') files.push(interactiveBomHtml(board, schematic));
  }
  const directory = (job.directory ?? '').replace(/^\/+|\/+$/g, '');
  const placed = directory
    ? files.map((file) => ({ ...file, filename: `${directory}/${file.filename}` }))
    : files;
  const fingerprint = boardFingerprint(board);
  const manifest = [
    `Job: ${job.name}`,
    `Project: ${project}`,
    `Variant: ${options.variant ?? 'default'}`,
    `Board fingerprint: ${fingerprint}`,
    `Generated: ${new Date().toISOString()}`,
    `Files: ${placed.length}`,
    ...placed.map((file) => `  ${file.filename} (${file.content.length} bytes)`),
    dnp.length ? `DNP: ${dnp.join(', ')}` : 'DNP: none',
    '',
  ].join('\n');
  return {
    name: job.name,
    files: [
      ...placed,
      { filename: directory ? `${directory}/MANIFEST.txt` : 'MANIFEST.txt', content: manifest },
    ],
    fingerprint,
    preflight: preflight(board),
    manifest,
  };
}

/** Assembly variant bundle: position/BOM/drawings filtered by DNP + report. */
export function variantBundle(
  board: Board,
  schematic: Schematic | undefined,
  variant: string,
  dnpReferences: string[],
): OutputFile[] {
  const populated = board.footprints.filter(
    (fp) => !fp.reference.startsWith('#') && !dnpReferences.includes(fp.reference),
  );
  const report = [
    `Variant: ${variant}`,
    `Populated: ${populated.length}`,
    `DNP (${dnpReferences.length}): ${dnpReferences.join(', ') || 'none'}`,
    ...populated.map((fp) => `${fp.reference} ${fp.value} ${fp.libId}`),
    '',
  ].join('\n');
  return [
    positionFile(board, { dnpReferences, variant }),
    assemblyDrawing(board, 'top', 'svg', dnpReferences),
    assemblyDrawing(board, 'bottom', 'svg', dnpReferences),
    ...(schematic ? [bomFile(schematic)] : []),
    { filename: `variant-${variant}-dnp-report.txt`, content: report },
  ];
}

export { fabricationBundle };
export const netNames = (board: Board) => board.nets.map((net) => netName(board, net.id));
