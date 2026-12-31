import type { DisplayGeometry, StereoMode } from './video-codecs';

/**
 * Display geometry (§3): anamorphic SAR/DAR, rotation metadata (with
 * manual override winning), and 3D packing per-eye dimensions.
 */
export function displayGeometryPlan(input: {
  width?: number | null | undefined;
  height?: number | null | undefined;
  sarNum?: number | null | undefined;
  sarDen?: number | null | undefined;
  rotationMetadata?: number | null | undefined;
  rotationOverride?: number | null | undefined;
  stereoMode?: StereoMode | null | undefined;
}): DisplayGeometry {
  const width = Math.max(0, Math.round(input.width ?? 0));
  const height = Math.max(0, Math.round(input.height ?? 0));
  const sarNum = input.sarNum && input.sarNum > 0 ? input.sarNum : 1;
  const sarDen = input.sarDen && input.sarDen > 0 ? input.sarDen : 1;
  const anamorphic = sarNum !== sarDen;
  const rawRotation = input.rotationOverride ?? input.rotationMetadata ?? 0;
  const normalized = (((Math.round(rawRotation / 90) * 90) % 360) + 360) % 360;
  const rotation = normalized as 0 | 90 | 180 | 270;
  const rotated = rotation === 90 || rotation === 270;
  const warnings: string[] = [];
  if (rawRotation % 90 !== 0) {
    warnings.push(`Rotation ${rawRotation}° is not a quarter turn; snapped to ${rotation}°.`);
  }
  let displayWidth = Math.round((width * sarNum) / sarDen);
  let displayHeight = height;
  if (rotated) [displayWidth, displayHeight] = [displayHeight, displayWidth];
  const stereoMode = input.stereoMode ?? 'mono';
  let perEyeWidth: number | null = null;
  let perEyeHeight: number | null = null;
  if (stereoMode === 'side-by-side') {
    perEyeWidth = Math.floor(displayWidth / 2);
    perEyeHeight = displayHeight;
  } else if (stereoMode === 'top-bottom') {
    perEyeWidth = displayWidth;
    perEyeHeight = Math.floor(displayHeight / 2);
  } else if (stereoMode === 'frame-packed') {
    perEyeWidth = displayWidth;
    perEyeHeight = displayHeight;
    warnings.push(
      'Frame-packed MVC: per-eye decode depends on server MVC support; SBS/TAB renditions are the fallback.',
    );
  } else if (stereoMode === 'anaglyph') {
    perEyeWidth = displayWidth;
    perEyeHeight = displayHeight;
  }
  return {
    displayWidth,
    displayHeight,
    dar: displayHeight > 0 ? Math.round((displayWidth / displayHeight) * 1000) / 1000 : 0,
    anamorphic,
    rotation,
    rotated,
    stereoMode,
    perEyeWidth,
    perEyeHeight,
    warnings,
    note: [
      anamorphic
        ? `Anamorphic SAR ${sarNum}:${sarDen} stretches ${width}×${height} to ${displayWidth}×${displayHeight}.`
        : 'Square pixels.',
      rotation
        ? `Rotation ${rotation}° ${input.rotationOverride != null ? 'from manual override' : 'from container metadata'} honoured.`
        : input.rotationOverride != null
          ? 'Manual override clears the metadata rotation.'
          : 'No rotation.',
      stereoMode !== 'mono' ? `3D ${stereoMode}: ${perEyeWidth}×${perEyeHeight} per eye.` : '2D.',
    ].join(' '),
  };
}
