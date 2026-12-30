export interface ErcMarker {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  reference?: string | undefined;
  /** Click-to-locate target (slice 30). */
  x?: number | undefined;
  y?: number | undefined;
  uuid?: string | undefined;
  sheetPath?: string | undefined;
  sheetName?: string | undefined;
}
