/**
 * Manufacturing outputs (slice 3, docs/plans/kicad-editor.md §9): Gerber
 * RS-274X with X2 file-function attributes, Excellon drill, pick-and-place,
 * grouped BOM, IPC-D-356 netlist, Gerber job file, and a preflight report.
 * Pure functions over the board/schematic models; the server exposes them
 * through `kicad.output.*` (auto-MCP) and the panel downloads the same
 * payloads. Coordinates are KiCad millimetres (Y down); Gerber/Excellon
 * output negates Y (Y up), matching KiCad's own plot convention.
 */
import { type Board, netName, padPosition, ratsnest, runDrc } from './board';
import type { Schematic } from './schematic';

export interface OutputFile {
  filename: string;
  content: string;
}

const FAB_LAYERS: Array<{ layer: string; suffix: string; fileFunction: string }> = [
  { layer: 'F.Cu', suffix: 'F_Cu', fileFunction: 'Copper,L1,Top' },
  { layer: 'B.Cu', suffix: 'B_Cu', fileFunction: 'Copper,L2,Bot' },
  { layer: 'F.Mask', suffix: 'F_Mask', fileFunction: 'Soldermask,Top' },
  { layer: 'B.Mask', suffix: 'B_Mask', fileFunction: 'Soldermask,Bot' },
  { layer: 'F.Paste', suffix: 'F_Paste', fileFunction: 'Paste,Top' },
  { layer: 'B.Paste', suffix: 'B_Paste', fileFunction: 'Paste,Bot' },
  { layer: 'F.SilkS', suffix: 'F_Silkscreen', fileFunction: 'Legend,Top' },
  { layer: 'B.SilkS', suffix: 'B_Silkscreen', fileFunction: 'Legend,Bot' },
  { layer: 'Edge.Cuts', suffix: 'Edge_Cuts', fileFunction: 'Profile,NP' },
];

/** Gerber coordinate: 4 integer + 6 decimal digits, sign only when negative. */
const coord = (value: number) => {
  const scaled = Math.round(Math.abs(value) * 1_000_000);
  return `${value < 0 ? '-' : ''}${String(scaled).padStart(10, '0')}`;
};
const point = (x: number, y: number) => `X${coord(x)}Y${coord(-y)}`;
const num = (value: number) => Number(value.toFixed(6)).toString();

interface Aperture {
  code: number;
  definition: string;
}

class GerberWriter {
  private apertures = new Map<string, Aperture>();
  private body: string[] = [];
  private currentAperture = 0;

  private aperture(definition: string): number {
    let entry = this.apertures.get(definition);
    if (!entry) {
      entry = { code: 10 + this.apertures.size, definition };
      this.apertures.set(definition, entry);
    }
    return entry.code;
  }

  private select(code: number) {
    if (code !== this.currentAperture) {
      this.body.push(`D${code}*`);
      this.currentAperture = code;
    }
  }

  /** Flash a pad/via shape at a centre. */
  flash(
    shape: 'circle' | 'rect' | 'oval' | 'roundrect',
    w: number,
    h: number,
    x: number,
    y: number,
  ) {
    const definition =
      shape === 'circle'
        ? `C,${num(w)}`
        : shape === 'oval'
          ? `O,${num(w)}X${num(h)}`
          : `R,${num(w)}X${num(h)}`;
    this.select(this.aperture(definition));
    this.body.push(`${point(x, y)}D03*`);
  }

  /** Draw a stroked segment with a round aperture of the given width. */
  draw(x1: number, y1: number, x2: number, y2: number, width: number) {
    this.select(this.aperture(`C,${num(Math.max(width, 0.01))}`));
    this.body.push(`${point(x1, y1)}D02*`, `${point(x2, y2)}D01*`);
  }

  /** Filled polygon region (zone copper). */
  region(polygon: Array<[number, number]>) {
    if (polygon.length < 3) return;
    this.body.push('G36*');
    polygon.forEach(([x, y], index) => {
      this.body.push(`${point(x, y)}${index === 0 ? 'D02' : 'D01'}*`);
    });
    const [x, y] = polygon[0] as [number, number];
    this.body.push(`${point(x, y)}D01*`, 'G37*');
  }

  circleOutline(x: number, y: number, radius: number, width: number) {
    this.select(this.aperture(`C,${num(Math.max(width, 0.01))}`));
    this.body.push('G75*', `${point(x + radius, y)}D02*`, 'G02*');
    this.body.push(`${point(x + radius, y)}I${coord(-radius)}J${coord(0)}D01*`, 'G01*');
  }

  render(fileFunction: string): string {
    const header = [
      'G04 Dockflow Gerber plot*',
      '%TF.GenerationSoftware,Dockflow,Dockflow,1.0*%',
      `%TF.FileFunction,${fileFunction}*%`,
      '%TF.FilePolarity,Positive*%',
      '%FSLAX46Y46*%',
      '%MOMM*%',
      ...[...this.apertures.values()].map((a) => `%ADD${a.code}${a.definition}*%`),
      '%LPD*%',
    ];
    return [...header, ...this.body, 'M02*', ''].join('\n');
  }
}

function plotLayer(board: Board, layer: string): string {
  const writer = new GerberWriter();
  const side = layer.startsWith('B.') ? 'B.Cu' : 'F.Cu';
  const isCopper = layer === 'F.Cu' || layer === 'B.Cu';
  const isMask = layer.endsWith('.Mask');
  const isPaste = layer.endsWith('.Paste');

  for (const footprint of board.footprints) {
    for (const pad of footprint.pads) {
      const padSide = pad.type === 'thru_hole' ? side : footprint.layer;
      const onLayer =
        (isCopper && (pad.type === 'thru_hole' || padSide === layer)) ||
        ((isMask || isPaste) &&
          padSide === side &&
          pad.layers.some((l) => l.endsWith(isMask ? '.Mask' : '.Paste')));
      if (!onLayer) continue;
      const [x, y] = padPosition(footprint, pad);
      const expansion = isMask ? 0.1 : 0;
      writer.flash(pad.shape, pad.width + expansion, pad.height + expansion, x, y);
    }
  }
  if (isCopper) {
    for (const track of board.tracks.filter((t) => t.layer === layer)) {
      writer.draw(track.start[0], track.start[1], track.end[0], track.end[1], track.width);
    }
    for (const via of board.vias) writer.flash('circle', via.size, via.size, via.x, via.y);
    for (const zone of board.zones.filter((z) => z.layer === layer)) writer.region(zone.polygon);
  }
  for (const graphic of board.graphics.filter((g) => g.layer === layer)) {
    if (graphic.kind === 'line') {
      writer.draw(
        graphic.start[0],
        graphic.start[1],
        graphic.end[0],
        graphic.end[1],
        graphic.width,
      );
    } else if (graphic.kind === 'rect') {
      const [x1, y1] = graphic.start;
      const [x2, y2] = graphic.end;
      writer.draw(x1, y1, x2, y1, graphic.width);
      writer.draw(x2, y1, x2, y2, graphic.width);
      writer.draw(x2, y2, x1, y2, graphic.width);
      writer.draw(x1, y2, x1, y1, graphic.width);
    } else if (graphic.kind === 'circle') {
      const radius = Math.abs(graphic.end[0] - graphic.start[0]);
      writer.circleOutline(graphic.start[0], graphic.start[1], radius, graphic.width);
    }
    // Text graphics carry no stroke geometry in the model; reference/value
    // silk text is a later slice (vector font), noted in the plan.
  }
  const meta = FAB_LAYERS.find((entry) => entry.layer === layer);
  return writer.render(meta?.fileFunction ?? 'Other');
}

export interface GerberOptions {
  projectName?: string;
  layers?: string[];
}

/** One Gerber file per fabrication layer (KiCad naming: `<project>-<layer>.gbr`). */
export function plotGerbers(board: Board, options: GerberOptions = {}): OutputFile[] {
  const project = options.projectName ?? 'dockflow';
  const layers = FAB_LAYERS.filter(
    (entry) => !options.layers || options.layers.includes(entry.layer),
  );
  return layers.map((entry) => ({
    filename: `${project}-${entry.suffix}.gbr`,
    content: plotLayer(board, entry.layer),
  }));
}

/** Gerber job file (`.gbrjob`) describing the plotted set. */
export function gerberJobFile(board: Board, options: GerberOptions = {}): OutputFile {
  const project = options.projectName ?? 'dockflow';
  const files = plotGerbers(board, options).map((file) => {
    const entry = FAB_LAYERS.find((candidate) => file.filename.includes(candidate.suffix));
    return {
      Path: file.filename,
      FileFunction: entry?.fileFunction ?? 'Other',
      FilePolarity: 'Positive',
    };
  });
  const outline = boardBounds(board);
  const job = {
    Header: {
      GenerationSoftware: { Vendor: 'Dockflow', Application: 'Dockflow', Version: '1.0' },
      CreationDate: new Date().toISOString(),
    },
    GeneralSpecs: {
      ProjectId: { Name: project, GUID: board.uuid, Revision: '1' },
      Size: { X: round3(outline.width), Y: round3(outline.height) },
      LayerNumber: 2,
      BoardThickness: board.thickness,
      Finish: 'None',
    },
    FilesAttributes: files,
  };
  return { filename: `${project}-job.gbrjob`, content: `${JSON.stringify(job, null, 2)}\n` };
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;

export function boardBounds(board: Board) {
  const points: Array<[number, number]> = [];
  for (const footprint of board.footprints) points.push([footprint.x, footprint.y]);
  for (const track of board.tracks) points.push(track.start, track.end);
  for (const graphic of board.graphics) points.push(graphic.start, graphic.end);
  if (points.length === 0) return { minX: 0, minY: 0, width: 0, height: 0 };
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { minX, minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
}

interface DrillHole {
  x: number;
  y: number;
  diameter: number;
  plated: boolean;
}

function drillHoles(board: Board): DrillHole[] {
  const holes: DrillHole[] = [];
  for (const via of board.vias)
    holes.push({ x: via.x, y: via.y, diameter: via.drill, plated: true });
  for (const footprint of board.footprints) {
    for (const pad of footprint.pads) {
      if (!pad.drill) continue;
      const [x, y] = padPosition(footprint, pad);
      holes.push({ x, y, diameter: pad.drill, plated: pad.type === 'thru_hole' });
    }
  }
  return holes;
}

function excellon(holes: DrillHole[], plated: boolean | null): string {
  const selected = holes.filter((hole) => plated === null || hole.plated === plated);
  const tools = [...new Set(selected.map((hole) => round3(hole.diameter)))].sort((a, b) => a - b);
  const lines = [
    'M48',
    ';DRILL file {Dockflow} date ' + new Date().toISOString(),
    ';FORMAT=3:3 / absolute / metric / decimal',
    'FMAT,2',
    'METRIC,TZ,000.000',
  ];
  tools.forEach((diameter, index) => {
    lines.push(`T${index + 1}C${diameter.toFixed(3)}`);
  });
  lines.push('%', 'G90', 'G05');
  tools.forEach((diameter, index) => {
    lines.push(`T${index + 1}`);
    for (const hole of selected.filter((h) => round3(h.diameter) === diameter)) {
      lines.push(`X${hole.x.toFixed(3)}Y${(-hole.y).toFixed(3)}`);
    }
  });
  lines.push('T0', 'M30', '');
  return lines.join('\n');
}

export interface DrillOptions {
  projectName?: string;
  /** Separate PTH/NPTH files (KiCad default) or one combined file. */
  separate?: boolean;
}

export function plotDrill(board: Board, options: DrillOptions = {}): OutputFile[] {
  const project = options.projectName ?? 'dockflow';
  const holes = drillHoles(board);
  if (options.separate === false) {
    return [{ filename: `${project}.drl`, content: excellon(holes, null) }];
  }
  return [
    { filename: `${project}-PTH.drl`, content: excellon(holes, true) },
    { filename: `${project}-NPTH.drl`, content: excellon(holes, false) },
  ];
}

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export interface PositionOptions {
  format?: 'csv' | 'ascii';
  side?: 'top' | 'bottom' | 'both';
  smdOnly?: boolean;
  units?: 'mm' | 'inch';
}

/** Pick-and-place position file (KiCad column order). */
export function positionFile(board: Board, options: PositionOptions = {}): OutputFile {
  const side = options.side ?? 'both';
  const scale = options.units === 'inch' ? 1 / 25.4 : 1;
  const rows = board.footprints
    .filter((fp) => !fp.reference.startsWith('#'))
    .filter((fp) => side === 'both' || (side === 'top') === (fp.layer !== 'B.Cu'))
    .filter((fp) => !options.smdOnly || fp.pads.every((pad) => pad.type === 'smd'))
    .sort((a, b) => a.reference.localeCompare(b.reference, undefined, { numeric: true }))
    .map((fp) => [
      fp.reference,
      fp.value,
      fp.libId.split(':').pop() ?? fp.libId,
      (fp.x * scale).toFixed(4),
      (-fp.y * scale).toFixed(4),
      ((fp.angle % 360) + 360) % 360,
      fp.layer === 'B.Cu' ? 'bottom' : 'top',
    ]);
  if (options.format === 'ascii') {
    const header = 'Ref     Val       Package              PosX       PosY       Rot  Side';
    const body = rows.map(
      (row) =>
        `${String(row[0]).padEnd(8)}${String(row[1]).padEnd(10)}${String(row[2]).padEnd(21)}${String(row[3]).padStart(9)}  ${String(row[4]).padStart(9)}  ${String(row[5]).padStart(5)}  ${row[6]}`,
    );
    return { filename: 'positions.pos', content: [header, ...body, ''].join('\n') };
  }
  const header = ['Ref', 'Val', 'Package', 'PosX', 'PosY', 'Rot', 'Side'];
  const content = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  return { filename: 'positions.csv', content: `${content}\n` };
}

export interface BomOptions {
  format?: 'csv' | 'tsv';
  /** Column keys in order; defaults to the KiCad grouped BOM set. */
  columns?: Array<'references' | 'value' | 'footprint' | 'quantity' | 'datasheet'>;
}

/** Grouped BOM from the schematic (power symbols excluded, KiCad grouping). */
export function bomFile(schematic: Schematic, options: BomOptions = {}): OutputFile {
  const groups = new Map<string, { references: string[]; value: string; footprint: string }>();
  for (const symbol of schematic.symbols) {
    if (symbol.reference.startsWith('#')) continue;
    const key = `${symbol.value}\0${symbol.footprint}`;
    const group = groups.get(key) ?? {
      references: [],
      value: symbol.value,
      footprint: symbol.footprint,
    };
    group.references.push(symbol.reference);
    groups.set(key, group);
  }
  const columns = options.columns ?? ['references', 'value', 'footprint', 'quantity'];
  const titles: Record<string, string> = {
    references: 'References',
    value: 'Value',
    footprint: 'Footprint',
    quantity: 'Quantity',
    datasheet: 'Datasheet',
  };
  const delimiter = options.format === 'tsv' ? '\t' : ',';
  const escapeCell = options.format === 'tsv' ? (v: string | number) => String(v) : csvCell;
  const rows = [...groups.values()]
    .sort((a, b) =>
      (a.references[0] ?? '').localeCompare(b.references[0] ?? '', undefined, { numeric: true }),
    )
    .map((group) => {
      const values: Record<string, string | number> = {
        references: group.references
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
          .join(', '),
        value: group.value,
        footprint: group.footprint,
        quantity: group.references.length,
        datasheet: '~',
      };
      return columns.map((column) => escapeCell(values[column] ?? '')).join(delimiter);
    });
  const header = columns.map((column) => titles[column]).join(delimiter);
  return {
    filename: options.format === 'tsv' ? 'bom.tsv' : 'bom.csv',
    content: `${[header, ...rows].join('\n')}\n`,
  };
}

/** IPC-D-356 bare-board test netlist (simplified 356A records). */
export function ipc356File(board: Board, projectName = 'dockflow'): OutputFile {
  const lines = [
    `C  IPC-D-356 Netlist generated by Dockflow`,
    `C  Project: ${projectName}`,
    'P  CODE 00',
  ];
  const record = (net: string, ref: string, pin: string, x: number, y: number, layer: string) =>
    `327${net.padEnd(14).slice(0, 14)}   ${ref.padEnd(6).slice(0, 6)}-${pin.padEnd(4).slice(0, 4)} D${String(Math.round(x * 10000)).padStart(6, '0')}Y${String(Math.round(-y * 10000)).padStart(6, '0')}X${layer === 'B.Cu' ? '2' : '1'}`;
  for (const footprint of board.footprints) {
    for (const pad of footprint.pads) {
      const [x, y] = padPosition(footprint, pad);
      lines.push(
        record(
          netName(board, pad.netId) || 'N/C',
          footprint.reference,
          pad.number,
          x,
          y,
          footprint.layer,
        ),
      );
    }
  }
  for (const via of board.vias) {
    lines.push(record(netName(board, via.netId) || 'N/C', 'VIA', '', via.x, via.y, 'F.Cu'));
  }
  lines.push('999', '');
  return { filename: `${projectName}.d356`, content: lines.join('\n') };
}

export interface PreflightReport {
  ok: boolean;
  drcErrors: number;
  drcWarnings: number;
  unroutedNets: string[];
  zones: number;
  footprints: number;
  checks: Array<{ name: string; ok: boolean; detail: string }>;
}

/** Manufacturing preflight: DRC clean, nets routed, outline present. */
export function preflight(board: Board): PreflightReport {
  const markers = runDrc(board);
  const errors = markers.filter((marker) => marker.severity === 'error').length;
  const warnings = markers.length - errors;
  const unrouted = [...new Set(ratsnest(board).map((line) => line.net))];
  const hasOutline = board.graphics.some((graphic) => graphic.layer === 'Edge.Cuts');
  const checks = [
    { name: 'DRC errors', ok: errors === 0, detail: `${errors} error(s), ${warnings} warning(s)` },
    {
      name: 'Nets routed',
      ok: unrouted.length === 0,
      detail: unrouted.length ? `Unrouted: ${unrouted.join(', ')}` : 'All nets connected',
    },
    {
      name: 'Board outline',
      ok: hasOutline,
      detail: hasOutline ? 'Edge.Cuts present' : 'No Edge.Cuts outline',
    },
    {
      name: 'Footprints placed',
      ok: board.footprints.length > 0,
      detail: `${board.footprints.length} footprint(s)`,
    },
  ];
  return {
    ok: checks.every((check) => check.ok),
    drcErrors: errors,
    drcWarnings: warnings,
    unroutedNets: unrouted,
    zones: board.zones.length,
    footprints: board.footprints.length,
    checks,
  };
}

/** Full fabrication bundle: Gerbers + job + drill + position + IPC-356. */
export function fabricationBundle(board: Board, projectName = 'dockflow'): OutputFile[] {
  return [
    ...plotGerbers(board, { projectName }),
    gerberJobFile(board, { projectName }),
    ...plotDrill(board, { projectName }),
    positionFile(board),
    ipc356File(board, projectName),
  ];
}
