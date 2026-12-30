import { normalizeCropRect } from './normalize-crop-rect';
import {
  ASPECT_PRESETS,
  type AspectPreset,
  CROP_PRESETS,
  type CropPreset,
  type DisplayState,
  FIT_MODES,
  type FitMode,
} from './video-display';
import { clamp } from './video-display-clamp';

export function normalizeDisplay(input: Partial<DisplayState> | null | undefined): DisplayState {
  const raw = input ?? {};
  const rotation = [0, 90, 180, 270].includes(raw.rotation ?? 0)
    ? (raw.rotation as DisplayState['rotation'])
    : 0;
  return {
    aspect: ASPECT_PRESETS.includes(raw.aspect as AspectPreset)
      ? (raw.aspect as AspectPreset)
      : 'default',
    customAspect: clamp(raw.customAspect ?? 16 / 9, 0.1, 10, 16 / 9),
    crop: CROP_PRESETS.includes(raw.crop as CropPreset) ? (raw.crop as CropPreset) : 'none',
    customCrop: clamp(raw.customCrop ?? 16 / 9, 0.1, 10, 16 / 9),
    cropRect: normalizeCropRect(raw.cropRect),
    fit: FIT_MODES.includes(raw.fit as FitMode) ? (raw.fit as FitMode) : 'fit',
    zoom: clamp(raw.zoom ?? 1, 0.25, 8, 1),
    panX: clamp(raw.panX ?? 0, -1, 1, 0),
    panY: clamp(raw.panY ?? 0, -1, 1, 0),
    rotation,
    flipHorizontal: Boolean(raw.flipHorizontal),
    flipVertical: Boolean(raw.flipVertical),
  };
}
