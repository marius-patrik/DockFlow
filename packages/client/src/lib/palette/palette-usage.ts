/** Frecency record for one palette entry. */
export interface PaletteUsageEntry {
  count: number;
  lastUsedAt: number;
}

export type PaletteUsage = Record<string, PaletteUsageEntry>;

export const PALETTE_USAGE_STORAGE_KEY = 'dockflow.paletteUsage.v1';
