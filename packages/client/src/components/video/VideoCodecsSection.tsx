import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Film } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { classifyVideoCodec } from '@/lib/classify-video-codec';
import { codecsCatalogue } from '@/lib/codecs-catalogue';
import { videoCodecPlan } from '@/lib/video-codec-plan';

/**
 * Video slice 38 sidebar section (parity §3): codec catalogue with
 * playable/partial verdicts and client-direct expectations, plus a
 * classify + playback-plan readout (Hi10P, HDR, interlace, alpha,
 * rotation, anamorphic and 3D facts from the pure engine).
 */
export function VideoCodecsSection() {
  const { t } = useTranslation();
  const [codecName, setCodecName] = useState('hevc');
  const [pixFmt, setPixFmt] = useState('yuv420p10le');
  const [clientDirect, setClientDirect] = useState(false);
  const [clientHdr, setClientHdr] = useState(false);
  const [interlaced, setInterlaced] = useState(false);
  const catalogue = useMemo(() => codecsCatalogue(), []);
  const classification = classifyVideoCodec({ codecName, pixFmt });
  const plan = videoCodecPlan({
    codecName,
    pixFmt,
    width: 3840,
    height: 2160,
    fps: 24,
    clientDirect,
    clientHdr,
    colorTransfer: 'smpte2084',
    colorPrimaries: 'bt2020',
    hasStaticMetadata: true,
    fieldOrder: interlaced ? 'tt' : 'progressive',
  });
  const statusLabel = (status: string) =>
    status === 'playable'
      ? t('video.codecs.playable')
      : status === 'partial'
        ? t('video.codecs.partial')
        : t('video.codecs.statusOnly');
  const toggle = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center justify-between gap-2 text-sm">
      {label}
      <Checkbox checked={checked} onCheckedChange={(e) => onChange(e)} />
    </label>
  );
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Film className="size-4" /> {t('video.codecs.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.codecs.intro')}</p>
      <p className="text-xs text-muted-foreground">
        {t('video.codecs.summary', {
          playable: catalogue.playable,
          partial: catalogue.partial,
          clientCommon: catalogue.clientCommon,
        })}
      </p>
      <Input
        value={codecName}
        placeholder={t('video.codecs.codecPlaceholder')}
        onChange={(e) => setCodecName(e.target.value)}
        aria-label={t('video.codecs.codec')}
      />
      <Input
        value={pixFmt}
        placeholder={t('video.codecs.pixFmtPlaceholder')}
        onChange={(e) => setPixFmt(e.target.value)}
        aria-label={t('video.codecs.pixFmt')}
      />
      {toggle(t('video.codecs.clientDirect'), clientDirect, setClientDirect)}
      {toggle(t('video.codecs.clientHdr'), clientHdr, setClientHdr)}
      {toggle(t('video.codecs.interlaced'), interlaced, setInterlaced)}
      <p className="text-xs text-muted-foreground">
        {t('video.codecs.verdict', {
          label: plan.label,
          action: plan.action,
          bitDepth: classification.bitDepth ?? '?',
          chroma: classification.chroma ?? '?',
        })}
      </p>
      {plan.reasons.map((reason) => (
        <p key={reason} className="text-xs text-muted-foreground">
          {reason}
        </p>
      ))}
      {plan.warnings.map((warning) => (
        <p key={warning} className="text-xs text-muted-foreground">
          {warning}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">
        {t('video.codecs.hdr', { kind: plan.hdr.kind, mode: plan.hdr.mode })} {plan.hdr.note}
      </p>
      <p className="text-xs text-muted-foreground">{plan.geometry.note}</p>
      <div className="flex flex-col gap-1">
        {catalogue.codecs.map((codec) => (
          <p key={codec.id} className="text-xs text-muted-foreground">
            {codec.label} · {statusLabel(codec.status)} · {codec.clientDirect} — {codec.note}
          </p>
        ))}
      </div>
    </section>
  );
}
