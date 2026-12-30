/**
 * Music slice 9: podcasts (.agents/notes/plans/music-app.md). Pure feed logic —
 * RSS 2.0 / Atom parsing with iTunes + Podcasting 2.0 tags, OPML
 * import/export, Apple podcast directory mapping, and episode progress
 * rules. The server fetches feeds through the shared SSRF guard; this
 * module only turns text into data.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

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
