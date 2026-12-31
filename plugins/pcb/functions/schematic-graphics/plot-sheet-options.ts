// --- Plot -------------------------------------------------------------------
export interface PlotSheetOptions {
  format: 'svg' | 'pdf' | 'dxf' | 'hpgl' | 'ps';
  colour?: boolean | undefined;
  scope?: 'sheet' | 'all' | undefined;
  scale?: number | undefined;
  frame?: boolean | undefined;
}

export interface Item {
  kind: 'line' | 'rect' | 'circle' | 'text' | 'polyline';
  points: Array<[number, number]>;
  width: number;
  color: string;
  text?: string | undefined;
  size?: number | undefined;
  filled?: boolean | undefined;
}
