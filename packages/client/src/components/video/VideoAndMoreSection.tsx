import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { LayoutGrid } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { evaluateProfileDefaults } from '@/lib/evaluate-profile-defaults';
import { hdrAnalysis } from '@/lib/hdr-analysis';
import { multiViewLayout } from '@/lib/multi-view-layout';
import { phoneRemotePairing } from '@/lib/phone-remote-pairing';
import { theatrePlan } from '@/lib/theatre-plan';

/**
 * Video slice 35 sidebar section (parity §32): multi-view grid plan,
 * theatre mode, per-profile defaults, HDR readout, phone-remote code.
 */
export function VideoAndMoreSection({ queueLength }: { queueLength: number }) {
  const { t } = useTranslation();
  const [sources, setSources] = useState('');
  const [focus, setFocus] = useState(0);
  const [kids, setKids] = useState(false);
  const [rating, setRating] = useState('PG');
  const [maxCll, setMaxCll] = useState(1000);
  const [pairing, setPairing] = useState('');
  const grid = useMemo(
    () =>
      multiViewLayout(
        sources
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        focus,
      ),
    [sources, focus],
  );
  const theatre = useMemo(
    () => theatrePlan(typeof window === 'undefined' ? 1280 : window.innerWidth, queueLength),
    [queueLength],
  );
  const profile = evaluateProfileDefaults(
    kids
      ? { name: 'kids', ratingsCap: 'PG', allowSout: false, allowConvert: false, maxVolume: 0.6 }
      : { name: 'standard' },
    { kind: 'play', rating },
  );
  const hdr = hdrAnalysis({ maxCll, maxFall: Math.round(maxCll / 4), transfer: 'pq' });
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <LayoutGrid className="size-4" /> {t('video.more.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.more.intro')}</p>
      <label className="flex flex-col gap-1 text-sm">
        {t('video.more.multiView')}
        <Textarea
          className="min-h-16 rounded-md border bg-background px-2 py-1 text-sm"
          value={sources}
          onChange={(e) => setSources(e.target.value)}
          placeholder={t('video.more.multiViewHint')}
          aria-label={t('video.more.multiViewHint')}
        />
      </label>
      {grid.ok ? (
        <div className="grid grid-cols-2 gap-1">
          {grid.cells.map((cell) => (
            <Button
              variant="plain"
              size="none"
              key={cell.index}
              type="button"
              className="truncate rounded-md border px-2 py-3 text-start text-xs"
              onClick={() => setFocus(cell.index)}
            >
              {cell.source}{' '}
              {cell.audioFocus ? `· ${t('video.more.audioFocus')}` : `· ${t('video.more.muted')}`}
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{grid.reason}</p>
      )}
      <p className="text-xs text-muted-foreground">
        {t('video.more.theatre', {
          width: theatre.videoMaxWidth,
          rail: theatre.rail ? theatre.railWidth : 0,
        })}
        {theatre.reason ? ` (${theatre.reason})` : ''}
      </p>
      <label className="flex items-center justify-between gap-2 text-sm">
        {t('video.more.kidsProfile')}
        <Checkbox checked={kids} onCheckedChange={(e) => setKids(e)} />
      </label>
      <label className="flex items-center justify-between gap-2 text-sm">
        {t('video.more.rating')}
        <ChoiceSelect
          className="h-8 rounded-md border bg-background px-2 text-sm"
          value={rating}
          onValueChange={(e) => setRating(e)}
        >
          {['G', 'PG', 'PG-13', 'R', 'NC-17'].map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      <p className="text-xs text-muted-foreground">
        {profile.allowed ? t('video.more.allowed') : profile.refusals.join('; ')}
      </p>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>{t('video.more.maxCll')}</span>
        <NumericInput
          className="w-24"
          min={0}
          max={10000}
          step={1}
          unit="nits"
          aria-label={t('video.more.maxCll')}
          value={maxCll}
          onChange={setMaxCll}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {hdr.format} · MaxCLL {hdr.maxCll} · MaxFALL {hdr.maxFall} ·{' '}
        {t('video.more.toneMap', { nits: hdr.toneMapTargetNits })}
      </p>
      <Button variant="outline" size="sm" onClick={() => setPairing(phoneRemotePairing().code)}>
        {t('video.more.phoneRemote')}
      </Button>
      {pairing ? <p className="text-sm font-medium">{pairing}</p> : null}
    </section>
  );
}
