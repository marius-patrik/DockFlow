export interface IntersheetRef {
  label: string;
  kind: string;
  fromSheet: string;
  fromPage: string;
  /** Pages the label also appears on, e.g. `[2,3]`. */
  reference: string;
  targets: Array<{ sheet: string; page: string; path: string }>;
}

export interface NetHighlightLocation {
  path: string;
  sheet: string;
  wires: string[];
  labels: string[];
  pins: Array<{ reference: string; pin: string }>;
}
