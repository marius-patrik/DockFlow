import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { commonMusicMetadata } from '@dockflow/plugin-music/functions/common-music-metadata';
import { Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MUSIC_METADATA_FIELDS,
  type MusicMetadataField,
  type MusicMetadataPatch,
} from '../../functions/music-metadata';
import { normalizeExtendedMetadata } from '../../functions/music-metadata-depth';
import type { MusicLibraryTrack } from './music-library-views';

interface Props {
  tracks: MusicLibraryTrack[];
  saving: boolean;
  onClose: () => void;
  onSave: (ids: number[], patch: MusicMetadataPatch) => void;
}

const NUMERIC_FIELDS = new Set<MusicMetadataField>([
  'year',
  'trackNo',
  'discNo',
  'rating',
  'bpm',
  'replayGainTrackGainDb',
  'replayGainTrackPeak',
  'replayGainAlbumGainDb',
  'replayGainAlbumPeak',
  'tagPlayCount',
]);

export function MusicMetadataEditor({ tracks, saving, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const common = useMemo(
    () =>
      commonMusicMetadata(
        tracks.map((track) => {
          const extended = normalizeExtendedMetadata(track.extendedMetadata);
          return {
            ...track,
            ...extended,
            artists: extended.artists.join(', '),
            isrc: (track as MusicLibraryTrack & { isrc?: string | null }).isrc ?? null,
          };
        }),
      ),
    [tracks],
  );
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      MUSIC_METADATA_FIELDS.map((field) => [
        field,
        common[field] == null ? '' : String(common[field]),
      ]),
    ),
  );
  const [touched, setTouched] = useState<Set<MusicMetadataField>>(new Set());

  const setField = (field: MusicMetadataField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setTouched((current) => new Set(current).add(field));
  };

  const save = () => {
    const patch: MusicMetadataPatch = {};
    for (const field of touched) {
      const value = values[field]?.trim() ?? '';
      patch[field] =
        field === 'compilation'
          ? value === 'true'
          : value === ''
            ? null
            : NUMERIC_FIELDS.has(field)
              ? Number(value)
              : value;
    }
    if (Object.keys(patch).length)
      onSave(
        tracks.map((track) => track.id),
        patch,
      );
  };

  return (
    <section className="mb-4 rounded-lg border p-3" aria-label={t('music.editMetadata')}>
      <div className="mb-3 flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">
          {t('music.editMetadata')} · {tracks.length} {t('music.tracks')}
          {tracks.length === 1 ? ` · ${tracks[0]?.title}` : ''}
        </p>
        <Button
          variant="ghost"
          size="default"
          type="button"
          aria-label={t('music.close')}
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>
      {tracks.length > 1 && (
        <p className="mb-3 text-xs text-muted-foreground">{t('music.batchMetadataHint')}</p>
      )}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {MUSIC_METADATA_FIELDS.map((field) => (
          <label
            key={field}
            htmlFor={`music-meta-${field}`}
            className="flex flex-col gap-1 text-xs text-muted-foreground"
          >
            {t(`music.field_${field}`)}
            {field === 'compilation' ? (
              <span className="flex items-center gap-2 py-1.5 text-sm text-foreground">
                <Checkbox
                  id={`music-meta-${field}`}
                  checked={values.compilation === 'true'}
                  onCheckedChange={(event) => setField('compilation', event ? 'true' : 'false')}
                />
                {t('music.compilationHint')}
              </span>
            ) : field === 'embeddedLyrics' ? (
              <Textarea
                id={`music-meta-${field}`}
                value={values[field] ?? ''}
                rows={4}
                placeholder={
                  tracks.length > 1 && !(field in common) ? t('music.multipleValues') : undefined
                }
                onChange={(event) => setField(field, event.target.value)}
                className="rounded-md border bg-background px-2 py-1.5 text-sm text-foreground"
              />
            ) : field === 'rating' ? (
              <span className="flex items-center gap-1 py-1">
                {[1, 2, 3, 4, 5].map((rating) => (
                  <Button
                    variant="ghost"
                    size="default"
                    key={rating}
                    type="button"
                    aria-label={`${rating}/5`}
                    aria-pressed={Number(values.rating) === rating}
                    onClick={() =>
                      setField('rating', Number(values.rating) === rating ? '0' : String(rating))
                    }
                  >
                    <Star
                      className={`size-5 ${rating <= Number(values.rating) ? 'fill-current' : ''}`}
                    />
                  </Button>
                ))}
              </span>
            ) : (
              <Input
                id={`music-meta-${field}`}
                value={values[field] ?? ''}
                inputMode={NUMERIC_FIELDS.has(field) ? 'numeric' : undefined}
                placeholder={
                  tracks.length > 1 && !(field in common) ? t('music.multipleValues') : undefined
                }
                onChange={(event) => setField(field, event.target.value)}
                className="rounded-md border bg-background px-2 py-1.5 text-sm text-foreground"
              />
            )}
          </label>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Button
          variant="plain"
          size="none"
          type="button"
          disabled={saving || touched.size === 0}
          onClick={save}
          className="rounded-md border px-3 py-1.5 text-sm font-medium disabled:opacity-50"
        >
          {t('music.saveMetadata')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          onClick={onClose}
          className="rounded-md px-3 py-1.5 text-sm"
        >
          {t('music.close')}
        </Button>
      </div>
    </section>
  );
}
