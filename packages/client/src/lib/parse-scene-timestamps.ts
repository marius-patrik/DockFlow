// ---------------------------------------------------- scene chapters --

/** Parse ffmpeg `select='gt(scene,N)',showinfo` stderr pts_time values. */
export function parseSceneTimestamps(stderr: string): number[] {
  const times: number[] = [];
  for (const match of stderr.matchAll(/pts_time:([0-9]+(?:\.[0-9]+)?)/g)) {
    const value = Number(match[1]);
    if (Number.isFinite(value)) times.push(value);
  }
  return times;
}
