import { ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { assessHardLimits, type HardLimitProbe, VIDEO_HARD_LIMITS } from '@/lib/video-hard-limits';

const EME_SYSTEMS: Array<[string, string]> = [
  ['com.widevine.alpha', 'Widevine'],
  ['com.apple.fps', 'FairPlay'],
  ['com.microsoft.playready', 'PlayReady'],
];

const DECODE_CODECS: Array<[string, string]> = [
  ['avc1.640028', 'H.264'],
  ['hvc1.1.6.L120.90', 'HEVC'],
  ['av01.0.08M.08', 'AV1'],
];

/** Live client probe: EME key systems + hardware decode verdicts.
 * Every API is guarded — absence reports honestly as unknown. */
async function probeClient(): Promise<HardLimitProbe> {
  const emeKeySystems: string[] = [];
  if (typeof navigator !== 'undefined' && navigator.requestMediaKeySystemAccess) {
    for (const [keySystem, label] of EME_SYSTEMS) {
      try {
        await navigator.requestMediaKeySystemAccess(keySystem, [
          { initDataTypes: ['cenc'], videoCapabilities: [{ contentType: 'video/mp4' }] },
        ]);
        emeKeySystems.push(label);
      } catch {
        // Key system absent in this client — stated, not hidden.
      }
    }
  }
  const hardwareDecode: Record<string, boolean> = {};
  const mediaCapabilities = (
    navigator as Navigator & {
      mediaCapabilities?: {
        decodingInfo: (config: unknown) => Promise<{ supported: boolean; powerEfficient: boolean }>;
      };
    }
  ).mediaCapabilities;
  if (mediaCapabilities) {
    for (const [codec, label] of DECODE_CODECS) {
      try {
        const info = await mediaCapabilities.decodingInfo({
          type: 'file',
          video: {
            contentType: `video/mp4; codecs="${codec}"`,
            width: 1920,
            height: 1080,
            bitrate: 8_000_000,
            framerate: 30,
          },
        });
        hardwareDecode[label] = info.supported && info.powerEfficient;
      } catch {
        // Probe unsupported for this codec — omitted, stays unknown.
      }
    }
  }
  return { shell: 'web', emeKeySystems, hardwareDecode, bitstreamPassthrough: false };
}

/**
 * Video slice 27 sidebar section (parity §30): every hard limit
 * stated plainly with this client's live verdict and workaround.
 */
export function VideoHardLimitsSection() {
  const { t } = useTranslation();
  const [probe, setProbe] = useState<HardLimitProbe>({ shell: 'unknown' });
  useEffect(() => {
    let cancelled = false;
    probeClient()
      .then((result) => {
        if (!cancelled) setProbe(result);
      })
      .catch((error) => {
        reportCaughtError('probe video hard limits', error);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const verdicts = new Map(assessHardLimits(probe).map((verdict) => [verdict.id, verdict]));
  return (
    <section aria-label={t('video.hardLimits.title')} className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <ShieldAlert className="size-4" /> {t('video.hardLimits.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.hardLimits.intro')}</p>
      {VIDEO_HARD_LIMITS.map((entry) => (
        <div key={entry.id} className="space-y-0.5 text-xs">
          <p className="font-medium text-foreground">
            {entry.title}{' '}
            <span className="text-muted-foreground">
              ({t(`video.hardLimits.status.${entry.status}`)})
            </span>
          </p>
          <p className="text-muted-foreground">{entry.statement}</p>
          <p className="text-muted-foreground">{verdicts.get(entry.id)?.live}</p>
          {entry.workaround ? (
            <p className="text-muted-foreground">
              {t('video.hardLimits.workaround')}: {entry.workaround}
            </p>
          ) : null}
        </div>
      ))}
    </section>
  );
}
