export function refreshMatch(
  fps: number,
  refreshHz: number,
): { judder: boolean; repeatsPerSecond: number; verdict: string } {
  if (!(fps > 0) || !(refreshHz > 0)) {
    return { judder: false, repeatsPerSecond: 0, verdict: 'Unknown frame/refresh rate' };
  }
  const ratio = refreshHz / fps;
  const nearest = Math.round(ratio);
  const judder = Math.abs(ratio - nearest) > 0.02;
  return {
    judder,
    repeatsPerSecond: judder ? Math.round(Math.abs(refreshHz - nearest * fps)) : 0,
    verdict: judder
      ? `${fps} fps on a ${refreshHz} Hz display repeats frames unevenly (judder); matching the display to a multiple of the frame rate needs the native/Tauri shell.`
      : `${fps} fps divides evenly into ${refreshHz} Hz: smooth cadence.`,
  };
}
