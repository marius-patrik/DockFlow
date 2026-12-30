export interface AutoTagWanted {
  title: string;
  artist: string;
  album?: string | undefined;
  isrc?: string | null | undefined;
  year?: number | null | undefined;
}

export interface AutoTagCandidate {
  recordingId: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  releaseId: string;
  year: number | null;
  barcode: string;
  label: string;
  catalogueNumber: string;
  isrcs: string[];
  score: number;
  coverArtUrl: string | null;
}
