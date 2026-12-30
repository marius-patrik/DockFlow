export interface PodcastChapter {
  startSec: number;
  endSec: number | null;
  title: string;
  imageUrl: string;
  linkUrl: string;
  toc: boolean;
}

export interface TranscriptCue {
  startSec: number;
  endSec: number | null;
  speaker: string;
  text: string;
}

export interface TranscriptHit {
  cueIndex: number;
  startSec: number;
  speaker: string;
  snippet: string;
}

export interface RetentionEpisode {
  id: string;
  title: string;
  publishedAt: string | null;
  played: boolean;
  downloaded: boolean;
  bookmarked: boolean;
}

export interface RetentionRules {
  keepLatest?: number | undefined;
  keepDays?: number | undefined;
  keepUnplayed?: boolean | undefined;
  keepBookmarked?: boolean | undefined;
}

export interface RetentionDecision {
  id: string;
  title: string;
  action: 'keep' | 'delete';
  reason: string;
}

export interface AutoDownloadRules {
  enabled?: boolean | undefined;
  maxNew?: number | undefined;
  unplayedOnly?: boolean | undefined;
  order?: 'oldest-first' | 'newest-first' | undefined;
}

export interface QueueEpisode extends RetentionEpisode {
  durationSec: number | null;
  positionSec: number;
}

export interface SpeechPlaybackPlan {
  speed: number;
  silenceTrim: { enabled: boolean; thresholdDb: number; maxSilenceSec: number };
  voiceBoost: {
    enabled: boolean;
    compressor: { thresholdDb: number; ratio: number; attackMs: number; releaseMs: number };
    presenceEq: { frequencyHz: number; gainDb: number };
    makeupGainDb: number;
  };
}

export interface AudiobookChapterInput {
  title?: unknown | undefined;
  startSec?: unknown | undefined;
  endSec?: unknown | undefined;
  start_time?: unknown | undefined;
  end_time?: unknown | undefined;
  tags?: { title?: unknown } | undefined;
}
