import type { MusicQueueItem, MusicQueueState } from '@/lib/music-queue';

export interface QueueViewProps {
  queue: MusicQueueState;
  /** Playhead inside the current item, for remaining/end-time (slice 43). */
  positionMs?: number;
  onQueueChange: (queue: MusicQueueState) => void;
  onPlayItem: (index: number, item: MusicQueueItem) => void;
  onSaveAsPlaylist: () => void;
  onBrowse: () => void;
}

export interface MusicPlaylistTrack {
  id: number;
  title: string;
  artist: string;
  artworkUrl: string | null;
  durationMs: number | null;
}

export interface PlaylistViewProps {
  name: string;
  trackIds: number[];
  tracks: MusicPlaylistTrack[];
  onPlay: (index: number) => void;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSetTracks: (trackIds: number[]) => void;
  onBrowse: () => void;
}
