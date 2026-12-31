/** Sidecar file name for a track file ("Song.flac" → "Song.lrc"). */
export function sidecarLyricsName(trackFileName: string): string {
  const base = trackFileName.split(/[\\/]/).pop() ?? trackFileName;
  const dot = base.lastIndexOf('.');
  return `${dot > 0 ? base.slice(0, dot) : base}.lrc`;
}
