export interface DragPoint {
  x: number;
  y: number;
}

export interface ColourTableEntry {
  colour: string;
  locked: boolean;
  count: number;
}

export interface PdfLinkAnnotation {
  url: string;
  /** PDF page coordinates (origin bottom-left): [x1, y1, x2, y2]. */
  rect: [number, number, number, number];
  source: 'object' | 'slice';
  name: string;
}

export type BatchItemState = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

export interface BatchItem {
  filename: string;
  bytes: number;
  state: BatchItemState;
  error?: string | undefined;
}

export interface BatchProgress {
  items: BatchItem[];
  done: number;
  total: number;
  percent: number;
  bytesDone: number;
  bytesTotal: number;
  finished: boolean;
  cancelled: boolean;
}
