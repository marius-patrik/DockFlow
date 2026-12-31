import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { AudioLines } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { audioCodecPlan } from '@/lib/audio-codec-plan';
import { audioCodecsCatalogue } from '@/lib/audio-codecs-catalogue';
import { classifyAudioCodec } from '@/lib/classify-audio-codec';
import { selectAudioTrack } from '@/lib/select-audio-track';

/**
 * Video slice 39 sidebar section (parity §4): audio codec catalogue
 * with playable/partial verdicts and client-direct expectations, a
 * classify + playback-plan readout (HE-AAC, downmix, hi-res,
 * passthrough status) and a track-selection readout (language
 * preference order over a sample track list) from the pure engine.
 */
export function VideoAudioCodecsSection() {
  const { t } = useTranslation();
  const [codecName, setCodecName] = useState('dts');
  const [channels, setChannels] = useState('6');
  const [languages, setLanguages] = useState('cs, en');
  const [clientDirect, setClientDirect] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const catalogue = useMemo(() => audioCodecsCatalogue(), []);
  const classification = classifyAudioCodec({ codecName, sampleFmt: 's32' });
  const plan = audioCodecPlan({
    codecName,
    sampleFmt: 's32',
    channels: Number.parseInt(channels, 10) || null,
    sampleRate: 48_000,
    clientDirect,
    disabled,
  });
  const selection = selectAudioTrack(
    [
      {
        index: 1,
        codec: 'eac3',
        language: 'en',
        title: 'English 5.1',
        channels: 6,
        isDefault: true,
      },
      { index: 2, codec: 'aac', language: 'cs', title: 'Český dabing', channels: 2 },
      { index: 3, codec: 'aac', language: 'en', title: 'Commentary', channels: 2 },
    ],
    { languages: languages.split(',').map((l) => l.trim()), disabled },
  );
  const statusLabel = (status: string) =>
    status === 'playable'
      ? t('video.audioCodecs.playable')
      : status === 'partial'
        ? t('video.audioCodecs.partial')
        : t('video.audioCodecs.statusOnly');
  const toggle = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center justify-between gap-2 text-sm">
      {label}
      <Checkbox checked={checked} onCheckedChange={(e) => onChange(e)} />
    </label>
  );
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <AudioLines className="size-4" /> {t('video.audioCodecs.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.audioCodecs.intro')}</p>
      <p className="text-xs text-muted-foreground">
        {t('video.audioCodecs.summary', {
          playable: catalogue.playable,
          partial: catalogue.partial,
          clientCommon: catalogue.clientCommon,
        })}
      </p>
      <Input
        value={codecName}
        placeholder={t('video.audioCodecs.codecPlaceholder')}
        onChange={(e) => setCodecName(e.target.value)}
        aria-label={t('video.audioCodecs.codec')}
      />
      <Input
        value={channels}
        placeholder={t('video.audioCodecs.channelsPlaceholder')}
        onChange={(e) => setChannels(e.target.value)}
        aria-label={t('video.audioCodecs.channels')}
      />
      <Input
        value={languages}
        placeholder={t('video.audioCodecs.languagesPlaceholder')}
        onChange={(e) => setLanguages(e.target.value)}
        aria-label={t('video.audioCodecs.languages')}
      />
      {toggle(t('video.audioCodecs.clientDirect'), clientDirect, setClientDirect)}
      {toggle(t('video.audioCodecs.disabled'), disabled, setDisabled)}
      <p className="text-xs text-muted-foreground">
        {t('video.audioCodecs.verdict', {
          label: plan.label,
          action: plan.action,
          layout: plan.layout.label,
          bitDepth: classification.bitDepth ?? '?',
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
      <p className="text-xs text-muted-foreground">{plan.passthrough}</p>
      <p className="text-xs text-muted-foreground">
        {t('video.audioCodecs.selection', { reason: selection.reason })}
      </p>
      {selection.labels.map((label) => (
        <p key={label} className="text-xs text-muted-foreground">
          {label}
        </p>
      ))}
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
