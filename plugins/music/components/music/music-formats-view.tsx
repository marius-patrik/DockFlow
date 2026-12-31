import { adaptiveProfile } from '@dockflow/lib/adaptive-profile';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { useQuery } from '@tanstack/react-query';
import { AudioLines, Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from '../music-host/get-music-host';
/**
 * Music slice 28: Formats & codecs view — catalogue with playback
 * routes, transcode profiles with the adaptive-quality decision
 * for this connection, and the current track's real format info
 * (ffprobe server-side) with per-profile downloads. Same music.*
 * procedures MCP agents use.
 */
export function MusicFormatsView(props: { trackId: number | null; trackTitle: string }) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const [preferred, setPreferred] = useState('original');
  const catalogue = useQuery(trpc.music.formatCatalogue.queryOptions());
  const info = useQuery({
    ...trpc.music.trackFormatInfo.queryOptions({ trackId: props.trackId ?? 0 }),
    enabled: props.trackId !== null,
  });
  const connection = (
    navigator as Navigator & {
      connection?: { effectiveType?: string; saveData?: boolean; downlink?: number };
    }
  ).connection;
  const adaptive = adaptiveProfile({
    effectiveType: connection?.effectiveType,
    saveData: connection?.saveData,
    downlinkMbps: connection?.downlink,
    preferred,
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="flex items-center gap-2 text-base font-semibold">
          <AudioLines className="size-5" /> {t('music.formats')}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{t('music.formatsHint')}</p>
      </div>

      <section className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.formatsCurrent')}</p>
        {props.trackId === null ? (
          <p className="text-sm text-muted-foreground">{t('music.formatsNoTrack')}</p>
        ) : info.data ? (
          <div className="flex flex-col gap-1 text-sm">
            <p>
              <span className="font-medium">{info.data.title || props.trackTitle}</span>{' '}
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
                {info.data.badge.label}
              </span>
            </p>
            <p className="text-muted-foreground">
              {[
                info.data.format?.label,
                info.data.codec,
                info.data.container,
                info.data.bitrateKbps ? `${info.data.bitrateKbps} kbps` : null,
                info.data.sampleRateHz
                  ? `${Math.round(info.data.sampleRateHz / 100) / 10} kHz`
                  : null,
                info.data.bitDepth ? `${info.data.bitDepth}-bit` : null,
                info.data.channelLabel,
                info.data.downmixToStereo ? t('music.formatsDownmix') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {info.data.chapters.length > 0 && (
              <ul className="mt-1 flex flex-col gap-0.5 text-muted-foreground">
                {info.data.chapters.map((chapter) => (
                  <li key={`${chapter.startMs}-${chapter.title}`}>
                    {Math.floor(chapter.startMs / 60000)}:
                    {String(Math.floor(chapter.startMs / 1000) % 60).padStart(2, '0')}{' '}
                    {chapter.title}
                  </li>
                ))}
              </ul>
            )}
            {info.data.downloads.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {info.data.downloads.map((download) => (
                  <a
                    key={download.profileId}
                    href={download.url}
                    download
                    className="inline-flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs hover:bg-muted"
                  >
                    <Download className="size-3" /> {download.label}
                    {download.estimatedBytes
                      ? ` · ${(download.estimatedBytes / 1024 / 1024).toFixed(1)} MB`
                      : ''}
                  </a>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t('music.formatsLoading')}</p>
        )}
      </section>

      <section className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.formatsAdaptive')}</p>
        <label className="flex items-center gap-2 text-sm">
          {t('music.formatsPreferred')}
          <ChoiceSelect
            className="rounded-md border bg-background px-2 py-1"
            value={preferred}
            onValueChange={(event) => setPreferred(event)}
          >
            {(catalogue.data?.profiles ?? []).map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <p className="mt-2 text-sm text-muted-foreground">
          {t('music.formatsAdaptiveResult', {
            profile: adaptive.profileId,
            reason: adaptive.reason,
          })}
        </p>
      </section>

      <section className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.formatsCatalogue')}</p>
        <div className="flex flex-col gap-1.5">
          {(catalogue.data?.formats ?? []).map((format) => (
            <div key={format.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-medium">{format.label}</span>
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
                {t(`music.formatsRoute_${format.route}`)}
              </span>
              {format.lossless && (
                <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  {t('music.formatsLossless')}
                </span>
              )}
              <span className="text-muted-foreground">
                {format.extensions.map((ext) => `.${ext}`).join(' ')} — {format.note}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
