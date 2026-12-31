/** Honest source-health classification from probe facts. */
export function classifySourceHealth(input: {
  sizeBytes: number;
  probeOk: boolean;
  streamCount: number;
  encrypted: boolean;
}): { state: 'ok' | 'zero-byte' | 'corrupt' | 'encrypted' | 'no-streams'; message: string } {
  if (input.sizeBytes === 0)
    return {
      state: 'zero-byte',
      message: 'This file is empty (0 bytes) — there is nothing to play.',
    };
  if (input.encrypted)
    return {
      state: 'encrypted',
      message: 'This container is encrypted/password-protected; Dockflow cannot decrypt it.',
    };
  if (!input.probeOk)
    return {
      state: 'corrupt',
      message: 'ffprobe could not read this file — it is corrupt or not a media file.',
    };
  if (input.streamCount === 0)
    return { state: 'no-streams', message: 'No audio or video streams were found in this file.' };
  return { state: 'ok', message: 'Playable.' };
}
