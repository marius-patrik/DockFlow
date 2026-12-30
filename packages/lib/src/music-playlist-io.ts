export interface MatchableTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc?: string | null;
  location?: string | null;
}
