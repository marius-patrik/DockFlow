import type { TilingLayoutId } from './window-types';

/** Named layout preset: a saved window arrangement (slice 7). */
export interface LayoutPreset {
  id: string;
  name: string;
  /** Serialised layout blob (windows meta stripped, like workspace slots). */
  blob: unknown;
  tilingLayout: TilingLayoutId;
}

export const MAX_LAYOUT_PRESETS = 24;
