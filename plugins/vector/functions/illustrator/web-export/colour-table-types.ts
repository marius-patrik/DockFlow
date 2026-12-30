export interface ColourTableResult {
  palette: string[];
  mapping: Record<string, string>;
  applied: { from: string; to: string }[];
  ignored: { from: string; to: string; reason: 'invalid' | 'locked' | 'unknown' }[];
}

export interface ColourTableRow {
  colour: string;
  editedTo: string | null;
  locked: boolean;
  /** Document colours quantised onto this entry. */
  sources: number;
}

export interface HyperlinkTarget {
  kind: 'object' | 'slice';
  id: string;
  name: string;
  url: string;
  altText: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type BatchExportPhase =
  'queued' | 'rendering' | 'archiving' | 'done' | 'failed' | 'cancelled';

export interface BatchExportProgress {
  phase: BatchExportPhase;
  total: number;
  completed: number;
  currentFile: string | null;
  files: { filename: string; bytes: number }[];
  totalBytes: number;
  /** 0..100, archiving counts as the final step. */
  percent: number;
  error: string | null;
}
