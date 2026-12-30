export interface ImportReport {
  format: string;
  objects: number;
  conversions: string[];
}

export const ACI: [number, string][] = [
  [1, '#ff0000'],
  [2, '#ffff00'],
  [3, '#00ff00'],
  [4, '#00ffff'],
  [5, '#0000ff'],
  [6, '#ff00ff'],
  [7, '#ffffff'],
  [8, '#808080'],
  [9, '#c0c0c0'],
  [30, '#ff7f00'],
  [150, '#007fff'],
  [92, '#7fff00'],
];
