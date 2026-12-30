import path from 'node:path';
import type { DiscEntry, DiscInspection } from '@dockflow/client/lib/video-disc';
import { type DvdTitlePlan, type DvdVmg, type DvdVts, type MplsPlaylist } from '@dockflow/client/lib/video-disc-navigation';

export const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';

export const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';

export const CAPTURE_DIR = path.join(process.cwd(), 'data', 'video-cache', 'capture');

export const MAX_ENTRIES = 5000;

export const MAX_CAPTURES_PER_USER = 2;

export const UPLOAD_CAP_BYTES = 256 * 1024 * 1024;

export interface IsoFile extends DiscEntry {
  extent: number;
}

export const NAV_CAP_BYTES = 8 * 1024 * 1024;

export interface DiscSource {
  inspection: DiscInspection & { source: 'folder' | 'iso' | 'cue' };
  entries: DiscEntry[];
  /** Read a disc-relative file (case-insensitive), capped; null absent. */
  read: (rel: string) => Promise<Uint8Array | null>;
  /** Absolute path for a disc-relative file (ISO entries extract to cache). */
  materialize: (rel: string) => Promise<string>;
}

export interface PlaylistNav {
  titleId: string;
  file: string;
  playlist: MplsPlaylist;
}

export interface DvdNav {
  vmg: DvdVmg;
  vtsByNumber: Map<number, DvdVts>;
  plans: Map<number, DvdTitlePlan>;
}

export interface DiscNavigation {
  source: DiscSource;
  playlists: PlaylistNav[];
  dvd: DvdNav | null;
}
