/**
 * Music podcast depth smoke (slice 41): chapters, transcript search,
 * retention, auto-download, queue, speech, audiobook, procedures.
 * Pure — no DB.
 */
import { audiobookPlan } from '../../packages/client/src/lib/audiobook-plan';
import { autoDownloadPlan } from '../../packages/client/src/lib/auto-download-plan';
import { episodeQueuePlan } from '../../packages/client/src/lib/episode-queue-plan';
import { searchTranscript } from '../../packages/client/src/lib/music-podcast-depth-search-transcript';
import { parsePodcastChapters } from '../../packages/client/src/lib/parse-podcast-chapters';
import { parseTranscript } from '../../packages/client/src/lib/parse-transcript';
import { retentionPlan } from '../../packages/client/src/lib/retention-plan';
import { speechPlaybackPlan } from '../../packages/client/src/lib/speech-playback-plan';
import { musicPodcastDepthProcedures } from '../../packages/server/src/music-podcast-depth';

let failures = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    failures += 1;
    console.error(`FAIL ${name}`);
  }
}

const chapters = parsePodcastChapters({
  chapters: [
    { startTime: 0, title: 'Intro' },
    { startTime: 60, title: 'Main' },
  ],
});
check('chapters', chapters.length === 2 && chapters[0]?.endSec === 60);
const transcript = parseTranscript('1\n00:00:01,000 --> 00:00:03,000\nHello world');
check('transcript search', searchTranscript(transcript.cues, 'hello')[0]?.startSec === 1);
const episodes = [
  {
    id: 'a',
    title: 'A',
    publishedAt: '2026-01-01T00:00:00Z',
    played: true,
    downloaded: true,
    bookmarked: false,
  },
];
check(
  'retention',
  retentionPlan(episodes, { keepLatest: 0, keepDays: 1 }, new Date('2026-12-27'))[0]?.action ===
    'delete',
);
check(
  'auto-download',
  autoDownloadPlan([{ ...episodes[0]!, downloaded: false, played: false }], {}).length === 1,
);
check(
  'queue',
  episodeQueuePlan([{ ...episodes[0]!, played: false, durationSec: 600, positionSec: 0 }], {})
    .totalRemainingSec === 600,
);
check('speech', speechPlaybackPlan({ speed: 1.5 }).speed === 1.5);
check(
  'audiobook',
  audiobookPlan({ title: 'B', durationSec: 100, positionSec: 50 }).progressPercent === 50,
);
for (const name of [
  'podcastChapters',
  'podcastTranscript',
  'transcriptSearch',
  'podcastRetention',
  'podcastAutoDownload',
  'episodeQueue',
  'speechPlan',
  'audiobookPlan',
]) {
  check(`procedure ${name}`, name in musicPodcastDepthProcedures);
}
if (failures > 0) process.exit(1);
console.log('music podcast depth smoke ok');
