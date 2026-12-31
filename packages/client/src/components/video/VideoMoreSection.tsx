import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Captions, Clapperboard, Gauge, Scissors, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { formatTimestamp } from '@/lib/format-timestamp';
import { errorReason } from '@/lib/microcopy/error-reason';
import { useTRPC } from '@/lib/trpc';

/**
 * Video slice 7 sidebar section (parity §32): transcript + spoken-word
 * search with click-to-seek, scene chapter index, skip intro/credits,
 * loudness scan, clip/GIF/WebP export, storage manager, duplicates and
 * playback analytics, ambient/theatre toggles (panel-owned state).
 */

export function VideoMoreSection({
  currentPath,
  positionSec,
  onSeek,
  ambient,
  theatre,
  onToggleAmbient,
  onToggleTheatre,
}: {
  currentPath: string;
  positionSec: number;
  onSeek: (sec: number) => void;
  ambient: boolean;
  theatre: boolean;
  onToggleAmbient: () => void;
  onToggleTheatre: () => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [query, setQuery] = useState('');
  const [caption, setCaption] = useState('');
  const [clipFormat, setClipFormat] = useState<'gif' | 'webp' | 'mp4'>('gif');
  const onError = (error: unknown) =>
    toast.errorCopy({
      what: t('errorCopy.videoActionWhat'),
      why: errorReason(error),
      action: t('errorCopy.videoActionAction'),
      preserved: t('errorCopy.videoActionPreserved'),
    });
  const transcript = useMutation(trpc.video.transcript.mutationOptions({ onError }));
  const scenes = useMutation(trpc.video.sceneChapters.mutationOptions({ onError }));
  const loudness = useMutation(trpc.video.loudnessScan.mutationOptions({ onError }));
  const clip = useMutation(
    trpc.video.clipExport.mutationOptions({
      onSuccess: (result) =>
        toast.success(`Clip saved: ${result.path} (${Math.round(result.sizeBytes / 1024)} kB)`),
      onError,
    }),
  );
  const storage = useQuery(trpc.video.storageUsage.queryOptions());
  const duplicates = useQuery(trpc.video.duplicates.queryOptions());
  const analytics = useQuery(trpc.video.analytics.queryOptions());
  const disabled = !currentPath;
  const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Sparkles className="size-3.5" /> More
      </h3>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant={ambient ? 'default' : 'outline'} onClick={onToggleAmbient}>
          Ambient
        </Button>
        <Button size="sm" variant={theatre ? 'default' : 'outline'} onClick={onToggleTheatre}>
          Theatre
        </Button>
      </div>

      <div className="flex gap-1">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search spoken words…"
          aria-label="Transcript search"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || transcript.isPending}
          onClick={() => transcript.mutate({ path: currentPath, streamIndex: null, query })}
        >
          <Captions /> Transcript
        </Button>
      </div>
      {transcript.data ? (
        <div className="max-h-48 overflow-y-auto text-xs">
          <p className="text-muted-foreground">
            {transcript.data.cueCount} cues
            {transcript.data.language ? ` · ${transcript.data.language}` : ''}
            {query ? ` · ${transcript.data.hits.length} hits` : ''}
          </p>
          {(query ? transcript.data.hits : transcript.data.cues.slice(0, 100)).map((cue) => (
            <Button
              variant="row"
              size="sm"
              key={`${cue.startSec}-${cue.text}`}
              type="button"
              className="block w-full truncate text-start hover:bg-accent"
              onClick={() => onSeek(cue.startSec)}
            >
              <span className="tabular-nums text-muted-foreground">
                {formatTimestamp(cue.startSec)}
              </span>{' '}
              {cue.text}
            </Button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || scenes.isPending}
          onClick={() => scenes.mutate({ path: currentPath, threshold: 0.4, minGapSec: 20 })}
        >
          <Clapperboard /> Scene chapters
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || loudness.isPending}
          onClick={() => loudness.mutate({ path: currentPath })}
        >
          <Gauge /> Loudness
        </Button>
      </div>
      {scenes.data ? (
        <div className="max-h-32 overflow-y-auto text-xs">
          {scenes.data.skip.map((segment) => (
            <Button
              variant="row"
              size="sm"
              key={`${segment.kind}-${segment.startSec}`}
              type="button"
              className="block w-full text-start font-medium hover:bg-accent"
              onClick={() => onSeek(segment.endSec)}
            >
              Skip {segment.kind} ({formatTimestamp(segment.startSec)}–
              {formatTimestamp(segment.endSec)}
              {segment.source === 'heuristic' ? ', suggested' : ''})
            </Button>
          ))}
          {scenes.data.chapters.map((chapter) => (
            <Button
              variant="row"
              size="sm"
              key={chapter.startSec}
              type="button"
              className="block w-full text-start hover:bg-accent"
              onClick={() => onSeek(chapter.startSec)}
            >
              <span className="tabular-nums text-muted-foreground">
                {formatTimestamp(chapter.startSec)}
              </span>{' '}
              {chapter.title}
            </Button>
          ))}
        </div>
      ) : null}
      {loudness.data ? (
        <p className="text-xs text-muted-foreground">
          {loudness.data.integratedLufs.toFixed(1)} LUFS · peak{' '}
          {loudness.data.truePeakDbtp.toFixed(1)} dBTP · LRA{' '}
          {loudness.data.loudnessRangeLu.toFixed(1)} LU · gain to streaming{' '}
          {loudness.data.gainDb.streaming > 0 ? '+' : ''}
          {loudness.data.gainDb.streaming} dB
        </p>
      ) : null}

      <div className="flex gap-1">
        <Input
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          placeholder="Clip caption (optional)"
          aria-label="Clip caption"
        />
        <ChoiceSelect
          value={clipFormat}
          onValueChange={(event) => setClipFormat(event as typeof clipFormat)}
          aria-label="Clip format"
          className="rounded border bg-background px-1 text-xs"
        >
          <option value="gif">GIF</option>
          <option value="webp">WebP</option>
          <option value="mp4">MP4</option>
        </ChoiceSelect>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || clip.isPending}
          onClick={() =>
            clip.mutate({
              path: currentPath,
              startSec: Math.max(0, positionSec),
              endSec: positionSec + 5,
              format: clipFormat,
              width: 480,
              fps: 12,
              caption: caption || null,
            })
          }
        >
          <Scissors /> Clip 5s
        </Button>
      </div>

      <div className="text-xs text-muted-foreground">
        {storage.data ? (
          <p>
            Storage: cache {mb(storage.data.cacheBytes)} · outputs {mb(storage.data.outputBytes)}
          </p>
        ) : null}
        {analytics.data ? (
          <p>
            Watched {analytics.data.completed}/{analytics.data.started} started ·{' '}
            {Math.round(analytics.data.estimatedWatchedSec / 360) / 10} h estimated ·{' '}
            {analytics.data.totalPlays} plays
          </p>
        ) : null}
        {duplicates.data && duplicates.data.length > 0 ? (
          <p>
            {duplicates.data.length} duplicate title
            {duplicates.data.length === 1 ? '' : 's'} (best encode kept first):{' '}
            {duplicates.data.map((group) => group.title).join(', ')}
          </p>
        ) : null}
      </div>
    </section>
  );
}
