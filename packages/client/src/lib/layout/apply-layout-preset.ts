import { applyStackingOrder } from './apply-stacking-order';
import { isValidBlob } from './is-valid-blob';
import { loadLayout } from './load-layout';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setPreservingWindowsMeta } from './set-preserving-windows-meta';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';

/** Apply a preset to the active workspace (replaces its arrangement). */
export function applyLayoutPreset(id: string): boolean {
  const preset = windowsMeta.presets.find((entry) => entry.id === id);
  if (!api || !preset || !isValidBlob(preset.blob)) return false;
  setWindowsMeta({ ...windowsMeta, tilingLayout: preset.tilingLayout, minimized: [] });
  setPreservingWindowsMeta(true);
  try {
    loadLayout(preset.blob);
  } finally {
    setPreservingWindowsMeta(false);
  }
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}
