import {
  DEFAULT_ACCESSIBILITY_PREFS,
  type MusicAccessibilityPrefs,
  type MusicPaletteId,
  PALETTE_IDS,
} from '@dockflow/lib/music-accessibility';

export function parseAccessibilityPrefs(raw: string | null | undefined): MusicAccessibilityPrefs {
  if (!raw) return { ...DEFAULT_ACCESSIBILITY_PREFS };
  try {
    const parsed = JSON.parse(raw) as Partial<MusicAccessibilityPrefs>;
    return {
      announceTrackChanges: parsed.announceTrackChanges !== false,
      largeTargets: parsed.largeTargets === true,
      highContrastText: parsed.highContrastText === true,
      palette: PALETTE_IDS.includes(parsed.palette as MusicPaletteId)
        ? (parsed.palette as MusicPaletteId)
        : 'artwork',
      motion: parsed.motion === 'reduced' || parsed.motion === 'full' ? parsed.motion : 'system',
      captionsEnabled: parsed.captionsEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_ACCESSIBILITY_PREFS };
  }
}
