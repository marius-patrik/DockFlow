import { nextPresetName } from '@/lib/window-manager/next-preset-name';
import { upsertLayoutPreset } from '@/lib/window-manager/upsert-layout-preset';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { strippedBlob } from './workspaces-stripped-blob';

/** Save the current arrangement as a named preset (auto-named if omitted). */
export function saveLayoutPreset(name?: string): string | null {
  const blob = strippedBlob();
  if (!blob) return null;
  const presetName = name?.trim() ? name : nextPresetName(windowsMeta.presets);
  const presets = upsertLayoutPreset(
    windowsMeta.presets,
    presetName,
    blob,
    windowsMeta.tilingLayout,
  );
  if (!presets) return null;
  setWindowsMeta({ ...windowsMeta, presets });
  saveLayout();
  return (
    presets.find((preset) => preset.name.toLowerCase() === presetName.trim().toLowerCase())?.id ??
    null
  );
}
