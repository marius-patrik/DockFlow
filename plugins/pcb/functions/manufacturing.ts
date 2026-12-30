const gerberCoord = (value: number, options: GerberPlotOptions) => {
  const decimals = options.decimalPlaces ?? 6;
  const scaled = Math.round(Math.abs(value) * 10 ** decimals);
  return `${value < 0 ? '-' : ''}${String(scaled).padStart(4 + decimals, '0')}`;
};

const num = (value: number) => Number(value.toFixed(6)).toString();

export interface OutputFile {
  filename: string;
  content: string;
}

export const FAB_LAYERS: Array<{ layer: string; suffix: string; fileFunction: string }> = [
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

export interface GerberPlotOptions {
  units?: 'mm' | 'inch' | undefined;
  /** Decimal places in coordinates (KiCad 5 or 6); integer digits follow. */
  decimalPlaces?: 5 | 6 | undefined;
  /** Emit an aperture macro for roundrect pads instead of a rectangle. */
  apertureMacros?: boolean | undefined;
  /** Plot origin offset in mm, subtracted from every coordinate. */
  origin?: [number, number] | undefined;
}

interface Aperture {
  code: number;
  definition: string;
}

export class GerberWriter {
  private apertures = new Map<string, Aperture>();
  private body: string[] = [];
  private currentAperture = 0;
  constructor(private options: GerberPlotOptions = {}) {}
  private scale() {
    return this.options.units === 'inch' ? 1 / 25.4 : 1;
  }
  private point(x: number, y: number) {
    const [ox, oy] = this.options.origin ?? [0, 0];
    const scale = this.scale();
    return `X${gerberCoord((x - ox) * scale, this.options)}Y${gerberCoord(-(y - oy) * scale, this.options)}`;
  }
  private size(value: number) {
    return num(value * this.scale());
  }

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
        ? `C,${this.size(w)}`
        : shape === 'oval'
          ? `O,${this.size(w)}X${this.size(h)}`
          : shape === 'roundrect' && this.options.apertureMacros
            ? `RoundRect,${this.size(w)}X${this.size(h)}X${this.size(Math.min(w, h) * 0.25)}`
            : `R,${this.size(w)}X${this.size(h)}`;
    this.select(this.aperture(definition));
    this.body.push(`${this.point(x, y)}D03*`);
  }

  /** Draw a stroked segment with a round aperture of the given width. */
  draw(x1: number, y1: number, x2: number, y2: number, width: number) {
    this.select(this.aperture(`C,${this.size(Math.max(width, 0.01))}`));
    this.body.push(`${this.point(x1, y1)}D02*`, `${this.point(x2, y2)}D01*`);
  }

  /** Filled polygon region (zone copper). */
  region(polygon: Array<[number, number]>) {
    if (polygon.length < 3) return;
    this.body.push('G36*');
    polygon.forEach(([x, y], index) => {
      this.body.push(`${this.point(x, y)}${index === 0 ? 'D02' : 'D01'}*`);
    });
    const [x, y] = polygon[0] as [number, number];
    this.body.push(`${this.point(x, y)}D01*`, 'G37*');
  }

  circleOutline(x: number, y: number, radius: number, width: number) {
    this.select(this.aperture(`C,${this.size(Math.max(width, 0.01))}`));
    this.body.push('G75*', `${this.point(x + radius, y)}D02*`, 'G02*');
    this.body.push(
      `${this.point(x + radius, y)}I${gerberCoord(-radius * this.scale(), this.options)}J${gerberCoord(0, this.options)}D01*`,
      'G01*',
    );
  }

  render(fileFunction: string): string {
    const header = [
      'G04 Dockflow Gerber plot*',
      '%TF.GenerationSoftware,Dockflow,Dockflow,1.0*%',
      `%TF.FileFunction,${fileFunction}*%`,
      '%TF.FilePolarity,Positive*%',
      `%FSLAX4${this.options.decimalPlaces ?? 6}Y4${this.options.decimalPlaces ?? 6}*%`,
      this.options.units === 'inch' ? '%MOIN*%' : '%MOMM*%',
      ...(this.options.apertureMacros
        ? [
            '%AMRoundRect*',
            '0 RoundRect: w,h,r*',
            '1,1,$1-$3*2,$2,0,0,0*',
            '1,1,$1,$2-$3*2,0,0,0*',
            '1,1,$3*2,$3*2,$1/2-$3,$2/2-$3,0*',
            '1,1,$3*2,$3*2,-$1/2+$3,$2/2-$3,0*',
            '1,1,$3*2,$3*2,$1/2-$3,-$2/2+$3,0*',
            '1,1,$3*2,$3*2,-$1/2+$3,-$2/2+$3,0*%',
          ]
        : []),
      ...[...this.apertures.values()].map((a) => `%ADD${a.code}${a.definition}*%`),
      '%LPD*%',
    ];
    return [...header, ...this.body, 'M02*', ''].join('\n');
  }
}

export interface GerberOptions extends GerberPlotOptions {
  projectName?: string | undefined;
  layers?: string[] | undefined;
}

export interface DrillHole {
  x: number;
  y: number;
  diameter: number;
  plated: boolean;
}

export interface ExcellonOptions {
  units?: 'mm' | 'inch' | undefined;
  zeros?: 'decimal' | 'suppress-leading' | 'suppress-trailing' | undefined;
  origin?: [number, number] | undefined;
  minimalHeader?: boolean | undefined;
}

export interface DrillOptions extends ExcellonOptions {
  projectName?: string | undefined;
  /** Separate PTH/NPTH files (KiCad default) or one combined file. */
  separate?: boolean | undefined;
}

export interface PositionOptions {
  /** References treated as do-not-populate for this variant. */
  dnpReferences?: string[] | undefined;
  /** Exclude DNP references (default true when dnpReferences given). */
  excludeDnp?: boolean | undefined;
  variant?: string | undefined;
  format?: 'csv' | 'ascii' | 'gerber' | undefined;
  side?: 'top' | 'bottom' | 'both' | undefined;
  smdOnly?: boolean | undefined;
  units?: 'mm' | 'inch' | undefined;
}

export interface BomOptions {
  format?: 'csv' | 'tsv' | undefined;
  /** Column keys in order; defaults to the KiCad grouped BOM set. */
  columns?: Array<'references' | 'value' | 'footprint' | 'quantity' | 'datasheet'> | undefined;
}

export interface PreflightReport {
  ok: boolean;
  fingerprint: string;
  stale?: boolean;
  drcErrors: number;
  drcWarnings: number;
  unroutedNets: string[];
  zones: number;
  footprints: number;
  checks: Array<{ name: string; ok: boolean; detail: string }>;
}
