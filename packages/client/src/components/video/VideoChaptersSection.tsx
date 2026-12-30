import { ListVideo } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { chapterHotkeys } from '@/lib/chapter-hotkeys';
import { chapterNavigation } from '@/lib/chapter-navigation';
import { editionCatalogue } from '@/lib/edition-catalogue';
import { formatChapterTime } from '@/lib/format-chapter-time';
import { normalizeChapters } from '@/lib/normalize-chapters';
import { removeSkipMarker } from '@/lib/remove-skip-marker';
import { sceneIndex } from '@/lib/scene-index';
import { upsertSkipMarker } from '@/lib/upsert-skip-marker';
import type { SkipMarker } from '@/lib/video-chapters';

const SAMPLE_DURATION = 2700;
const SAMPLE_CHAPTERS = [
  { startSec: 0, title: 'Opening' },
  { startSec: 95, title: 'Intro' },
  { startSec: 720, title: 'Act one' },
  { startSec: 1500, title: 'Act two' },
  { startSec: 2520, title: 'Credits' },
];
const SAMPLE_EDITIONS = [
  {
    id: 'theatrical',
    label: 'Theatrical',
    ordered: false,
    isDefault: true,
    chapters: SAMPLE_CHAPTERS,
  },
  {
    id: 'ordered',
    label: 'Ordered (segment-linked)',
    ordered: true,
    chapters: [
      { startSec: 0, endSec: 720, title: 'Opening + intro' },
      { startSec: 0, endSec: 300, segmentUid: 'extra-segment', title: 'Linked extra' },
      { startSec: 720, title: 'Rest' },
    ],
  },
];

/**
 * Video chapters depth sidebar section (parity §14): named chapter menu
 * with navigation readout, dedicated hotkeys, manual skip-marker editor,
 * combined scene index, and MKV edition selection readout — all from the
 * pure `video-chapters` engine over a sample programme.
 */
export function VideoChaptersSection() {
  const { t } = useTranslation();
  const [position, setPosition] = useState('800');
  const [markers, setMarkers] = useState<SkipMarker[]>([]);
  const [markerLabel, setMarkerLabel] = useState('');
  const normalized = useMemo(() => normalizeChapters(SAMPLE_CHAPTERS, SAMPLE_DURATION), []);
  const positionSec = Math.min(SAMPLE_DURATION, Math.max(0, Number(position) || 0));
  const navigation = chapterNavigation(normalized.chapters, positionSec);
  const scenes = useMemo(
    () =>
      sceneIndex({
        chapters: normalized.chapters,
        sceneCuts: [400, 1100, 1900, 2300],
        durationSec: SAMPLE_DURATION,
      }),
    [normalized],
  );
  const editions = useMemo(
    () =>
      editionCatalogue(
        SAMPLE_EDITIONS,
        [{ uid: 'extra-segment', durationSec: 300 }],
        SAMPLE_DURATION,
      ),
    [],
  );
  const addMarker = () => {
    const result = upsertSkipMarker(
      markers,
      {
        id: `manual-${Math.round(positionSec)}`,
        kind: 'custom',
        startSec: positionSec,
        endSec: Math.min(SAMPLE_DURATION, positionSec + 30),
        label: markerLabel.trim() || t('video.chapters.skipLabel'),
        source: 'manual',
      },
      SAMPLE_DURATION,
    );
    if (result.errors.length === 0) setMarkers(result.markers);
  };
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <ListVideo className="size-4" /> {t('video.chapters.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.chapters.intro')}</p>
      <Input
        value={position}
        inputMode="numeric"
        placeholder={t('video.chapters.positionPlaceholder')}
        onChange={(e) => setPosition(e.target.value)}
        aria-label={t('video.chapters.position')}
      />
      <p className="text-xs text-muted-foreground">
        {t('video.chapters.current', {
          title: navigation.current?.title ?? '—',
          remaining: formatChapterTime(navigation.remainingInChapterSec),
          next:
            navigation.nextTargetSec != null ? formatChapterTime(navigation.nextTargetSec) : '—',
        })}
      </p>
      <div className="flex flex-col gap-1">
        {navigation.menu.map((chapter) => (
          <p key={chapter.index} className="text-xs text-muted-foreground">
            {chapter.active ? '▸ ' : ''}
            {chapter.startLabel} · {chapter.title} ({formatChapterTime(chapter.durationSec)})
          </p>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {t('video.chapters.hotkeys')}:{' '}
        {chapterHotkeys()
          .map((hotkey) => `${hotkey.label} ${hotkey.defaultBinding}`)
          .join(' · ')}
      </p>
      <Input
        value={markerLabel}
        placeholder={t('video.chapters.skipPlaceholder')}
        onChange={(e) => setMarkerLabel(e.target.value)}
        aria-label={t('video.chapters.skipLabel')}
      />
      <Button
        variant="plain"
        size="none"
        type="button"
        className="text-start text-xs underline"
        onClick={addMarker}
      >
        {t('video.chapters.addSkip')}
      </Button>
      {markers.map((marker) => (
        <p key={marker.id} className="text-xs text-muted-foreground">
          {t('video.chapters.skipEntry', {
            label: marker.label,
            start: formatChapterTime(marker.startSec),
            end: formatChapterTime(marker.endSec),
          })}{' '}
          <Button
            variant="plain"
            size="none"
            type="button"
            className="underline"
            onClick={() => setMarkers(removeSkipMarker(markers, marker.id))}
          >
            {t('video.chapters.removeSkip')}
          </Button>
        </p>
      ))}
      <p className="text-xs text-muted-foreground">
        {t('video.chapters.sceneIndex', {
          entries: scenes.entries.length,
          thumbnails: scenes.thumbnailScheduleSec.length,
        })}
      </p>
      {editions.editions.map((edition) => (
        <p key={edition.id} className="text-xs text-muted-foreground">
          {t('video.chapters.edition', {
            label: edition.label,
            chapters: edition.chapterCount,
            duration: formatChapterTime(edition.virtualDurationSec),
            state: edition.playable
              ? t('video.chapters.playable')
              : t('video.chapters.missingSegments'),
          })}
          {editions.selectedId === edition.id ? ` · ${t('video.chapters.selected')}` : ''}
        </p>
      ))}
    </section>
  );
}
