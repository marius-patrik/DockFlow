import path from 'node:path';

export const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
export const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';
export const CACHE_DIR = path.join(process.cwd(), 'data', 'video-cache');
export const MAX_SESSIONS_PER_USER = 16;
