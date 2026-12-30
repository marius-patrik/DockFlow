export interface PodcastFeed {
  title: string;
  author: string;
  description: string;
  artworkUrl: string;
  language: string;
  website: string;
  episodes: PodcastFeedEpisode[];
}

export interface PodcastFeedEpisode {
  guid: string;
  title: string;
  description: string;
  audioUrl: string;
  audioType: string;
  durationSec: number | null;
  publishedAt: string | null;
  episodeNo: number | null;
  seasonNo: number | null;
  chaptersUrl: string;
  transcriptUrl: string;
}

export interface PodcastDirectoryResult {
  title: string;
  author: string;
  feedUrl: string;
  artworkUrl: string;
  genre: string;
  episodeCount: number;
}

export interface OpmlSubscription {
  title: string;
  feedUrl: string;
}

export const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};
