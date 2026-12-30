import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { autoDownloadPlan } from '@/lib/auto-download-plan';
import { episodeQueuePlan } from '@/lib/episode-queue-plan';
import type { QueueEpisode } from '@/lib/music-podcast-depth';
import { searchTranscript } from '@/lib/music-podcast-depth-search-transcript';
import { parsePodcastChapters } from '@/lib/parse-podcast-chapters';
import { parseTranscript } from '@/lib/parse-transcript';
import { retentionPlan } from '@/lib/retention-plan';
import { speechPlaybackPlan } from '@/lib/speech-playback-plan';

/**
 * Podcast depth (slice 41): chapters + transcript search with
 * click-to-seek, retention / auto-download / queue readouts over the
 * selected podcast's episodes, speech playback parameters.
 */
export function MusicPodcastDepthSection({
  episodes,
  onSeek,
}: {
  episodes: QueueEpisode[];
  onSeek: (sec: number) => void;
}) {
  const { t } = useTranslation();
  const [transcript, setTranscript] = useState('');
  const [query, setQuery] = useState('');
  const [chaptersJson, setChaptersJson] = useState('');
  const [speed, setSpeed] = useState(1.25);
  const [silenceTrim, setSilenceTrim] = useState(true);
  const [voiceBoost, setVoiceBoost] = useState(true);

  const parsed = parseTranscript(transcript);
  const hits = searchTranscript(parsed.cues, query);
  const chapters = parsePodcastChapters(chaptersJson);
  const retention = retentionPlan(episodes, { keepLatest: 10, keepDays: 30 });
  const downloads = autoDownloadPlan(episodes, { maxNew: 3 });
  const queue = episodeQueuePlan(episodes, { speed });
  const speech = speechPlaybackPlan({ speed, silenceTrim, voiceBoost });
  const inputClass = 'min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm';

  return (
    <section className="flex flex-col gap-3 rounded-md border p-3">
      <div>
        <p className="text-sm font-medium">{t('music.podcastDepth')}</p>
        <p className="text-xs text-muted-foreground">{t('music.podcastDepthHint')}</p>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        {t('music.podcastTranscriptPaste')}
        <textarea
          value={transcript}
          onChange={(event) => setTranscript(event.target.value)}
          rows={4}
          className={inputClass}
        />
      </label>
      {parsed.cues.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {parsed.format} · {parsed.cues.length} {t('music.podcastTranscriptCues')}
        </p>
      )}
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('music.podcastTranscriptSearch')}
        aria-label={t('music.podcastTranscriptSearch')}
        className={inputClass}
      />
      <ul className="flex flex-col">
        {hits.map((hit) => (
          <li key={`${hit.cueIndex}-${hit.startSec}`}>
            <Button
              variant="row"
              size="sm"
              type="button"
              className="w-full rounded-md px-2 py-1 text-start text-sm hover:bg-muted"
              onClick={() => onSeek(hit.startSec)}
            >
              <span className="text-muted-foreground">
                {Math.floor(hit.startSec / 60)}:
                {String(Math.floor(hit.startSec % 60)).padStart(2, '0')}
              </span>{' '}
              {hit.speaker ? `${hit.speaker}: ` : ''}
              {hit.snippet}
            </Button>
          </li>
        ))}
      </ul>

      <label className="flex flex-col gap-1 text-sm">
        {t('music.podcastChaptersPaste')}
        <textarea
          value={chaptersJson}
          onChange={(event) => setChaptersJson(event.target.value)}
          rows={3}
          className={inputClass}
        />
      </label>
      <ul className="flex flex-col">
        {chapters
          .filter((chapter) => chapter.toc)
          .map((chapter) => (
            <li key={chapter.startSec}>
              <Button
                variant="row"
                size="sm"
                type="button"
                className="w-full rounded-md px-2 py-1 text-start text-sm hover:bg-muted"
                onClick={() => onSeek(chapter.startSec)}
              >
                {chapter.title || `${Math.floor(chapter.startSec)}s`}
              </Button>
            </li>
          ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <div className="flex items-center gap-1">
          {t('music.podcastSpeechSpeed')}
          <NumericInput
            aria-label={t('music.podcastSpeechSpeed')}
            min={0.5}
            max={3}
            step={0.05}
            value={speed}
            onChange={setSpeed}
            className="w-20"
          />
        </div>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={silenceTrim}
            onChange={(event) => setSilenceTrim(event.target.checked)}
          />
          {t('music.podcastSilenceTrim')}
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={voiceBoost}
            onChange={(event) => setVoiceBoost(event.target.checked)}
          />
          {t('music.podcastVoiceBoost')}
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        {speech.speed}× · {t('music.podcastQueueRemaining')}: {queue.queue.length} ·{' '}
        {Math.round(queue.totalRemainingSec / 60)} min · {t('music.podcastRetentionDelete')}:{' '}
        {retention.filter((decision) => decision.action === 'delete').length} ·{' '}
        {t('music.podcastAutoDownload')}: {downloads.length}
      </p>
    </section>
  );
}
