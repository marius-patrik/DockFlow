import type { PipelineKind, Rendition, VideoOptions, VideoProbe } from './video-types';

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
