/** Video session store + ffmpeg runner (split from ../video.ts). */
import path from 'node:path';
import type { PipelineKind, Rendition, VideoOptions, VideoProbe } from './video-types';

export const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
export const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';
export const CACHE_DIR = path.join(process.cwd(), 'data', 'video-cache');
export const MAX_SESSIONS_PER_USER = 16;
export interface VideoSession {
  id: string;
  userId: string;
  absPath: string;
  relPath: string;
  probe: VideoProbe;
  pipeline: PipelineKind;
  reason: string;
  cacheKey: string;
  positionSec: number;
  createdAt: number;
  options: VideoOptions;
  logoAbsPath: string | null;
  renditions: Rendition[];
}

export const sessions = new Map<string, VideoSession>();
export const segmentJobs = new Map<string, Promise<void>>();

export async function run(
  command: string[],
  timeoutMs: number,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  clearTimeout(timer);
  return { code, stdout, stderr };
}
