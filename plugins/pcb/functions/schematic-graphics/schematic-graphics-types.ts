import { KICAD_PAPER_SIZES_MM } from '../paper-sizes';

/** KiCad's default schematic text size (mm; 50 mil). */
export const SCHEMATIC_TEXT_FONT_SIZE_MM = 1.27;

export interface GraphicTextStyle {
  fontSize?: number | undefined;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  color?: string | undefined;
  justify?: 'left' | 'center' | 'right' | undefined;
}

export interface GraphicStroke {
  width?: number | undefined;
  type?: string | undefined;
  color?: string | undefined;
}

export interface GraphicFill {
  type?: 'none' | 'outline' | 'background' | 'color' | undefined;
  color?: string | undefined;
}

export interface TableCell {
  text: string;
  colSpan?: number | undefined;
  rowSpan?: number | undefined;
  style?: GraphicTextStyle | undefined;
  href?: string | undefined;
}

export type SchematicGraphic =
  | ({
      uuid: string;
      kind: 'text';
      text: string;
      x: number;
      y: number;
      angle?: number | undefined;
      href?: string | undefined;
    } & GraphicTextStyle)
  | ({
      uuid: string;
      kind: 'text_box';
      text: string;
      x: number;
      y: number;
      width: number;
      height: number;
      angle?: number | undefined;
      href?: string | undefined;
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    } & GraphicTextStyle)
  | {
      uuid: string;
      kind: 'polyline' | 'bezier';
      points: Array<[number, number]>;
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    }
  | {
      uuid: string;
      kind: 'rectangle';
      x: number;
      y: number;
      width: number;
      height: number;
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    }
  | {
      uuid: string;
      kind: 'circle';
      x: number;
      y: number;
      radius: number;
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    }
  | {
      uuid: string;
      kind: 'arc';
      start: [number, number];
      mid: [number, number];
      end: [number, number];
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    }
  | {
      uuid: string;
      kind: 'image';
      x: number;
      y: number;
      scale: number;
      widthPx: number;
      heightPx: number;
      opacity?: number | undefined;
      data: string;
    }
  | {
      uuid: string;
      kind: 'table';
      x: number;
      y: number;
      columnWidths: number[];
      rowHeights: number[];
      cells: TableCell[];
      stroke?: GraphicStroke | undefined;
    };

export interface TitleBlockFields {
  title: string;
  date: string;
  revision: string;
  company: string;
  comments: string[];
}

export interface PageSetup {
  paper: string;
  portrait: boolean;
  marginsMm: number;
  titleBlock: TitleBlockFields;
}

export const PAPER_SIZES_MM: Record<string, [number, number]> = {
  ...KICAD_PAPER_SIZES_MM,
  // Ledger is Tabloid rotated; KiCad lists both names.
  Ledger: [...(KICAD_PAPER_SIZES_MM.Tabloid ?? [0, 0])] as [number, number],
};

export const GRAPHIC_HEADS = new Set([
  'text',
  'text_box',
  'polyline',
  'rectangle',
  'circle',
  'arc',
  'bezier',
  'image',
  'table',
]);

// --- Ops --------------------------------------------------------------------
export type GraphicOp =
  | { type: 'add'; graphic: SchematicGraphic }
  | { type: 'update'; uuid: string; patch: Record<string, unknown> }
  | { type: 'delete'; uuid: string }
  | { type: 'move'; uuid: string; dx: number; dy: number }
  | { type: 'tableCell'; uuid: string; index: number; text: string }
  | { type: 'pageSetup'; setup: Partial<PageSetup> };
