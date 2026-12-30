import { waveformPeaks } from '@dockflow/plugin-music/functions/music-visualizer';

/**
 * Server waveform overview (music slice 10): decode a server-resident
 * track to mono 8 kHz s16 PCM with ffmpeg (argv only, capped output and
 * time) and reduce to normalised peaks. Cached per file path + mtime
 * size key supplied by the caller; the cache is process-local and
 * bounded.
 */

const MAX_PCM_BYTES = 64 * 1024 * 1024; // ~67 min at 8 kHz mono s16
const cache = new Map<string, number[]>();

export async function trackWaveformPeaks(
  file: string,
  cacheKey: string,
  buckets = 240,
): Promise<number[]> {
  const key = `${cacheKey}:${buckets}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const proc = Bun.spawn(
    [
      process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
      '-v',
      'error',
      '-i',
      file,
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-ar',
      '8000',
      '-f',
      's16le',
      '-',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const timer = setTimeout(() => proc.kill(), 60_000);
  try {
    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = proc.stdout.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_PCM_BYTES) {
        proc.kill();
        throw new Error('Track too long for waveform overview');
      }
      chunks.push(value);
    }
    const code = await proc.exited;
    if (code !== 0) throw new Error('ffmpeg could not decode this track');
    const bytes = new Uint8Array(total - (total % 2));
    let offset = 0;
    for (const chunk of chunks) {
      const take = Math.min(chunk.byteLength, bytes.byteLength - offset);
      if (take <= 0) break;
      bytes.set(chunk.subarray(0, take), offset);
      offset += take;
    }
    const samples = new Int16Array(bytes.buffer, 0, bytes.byteLength / 2);
    const peaks = waveformPeaks(samples, buckets, true);
    if (cache.size >= 64) cache.clear();
    cache.set(key, peaks);
    return peaks;
  } finally {
    clearTimeout(timer);
  }
}
