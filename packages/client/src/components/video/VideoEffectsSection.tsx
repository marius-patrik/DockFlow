import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { chainAdd } from '@/lib/chain-add';
import { chainCost } from '@/lib/chain-cost';
import { chainMove } from '@/lib/chain-move';
import { chainRemove } from '@/lib/chain-remove';
import { chainToggleBypass } from '@/lib/chain-toggle-bypass';
import { liveAdjustmentCssFilter } from '@/lib/live-adjustment-css-filter';
import { normaliseChain } from '@/lib/normalise-chain';
import { parseChainPreset } from '@/lib/parse-chain-preset';
import { searchVideoEffects } from '@/lib/search-video-effects';
import { serialiseChainPreset } from '@/lib/serialise-chain-preset';
import { splitPreviewPlan } from '@/lib/split-preview-plan';
import {
  VIDEO_CHAIN_PRESETS,
  type VideoChainEntry,
  type VideoChainPreset,
} from '@/lib/video-effects';

const CHAIN_KEY = 'dockflow.video.effectsChain';
const PRESETS_KEY = 'dockflow.video.effectsPresets';

function loadChain(): VideoChainEntry[] {
  try {
    return normaliseChain(JSON.parse(readScopedMirror(CHAIN_KEY) ?? '[]'));
  } catch (error) {
    ignoreCaughtError(
      'read video effects chain',
      error,
      'an unreadable saved chain reads as empty',
    );
    return [];
  }
}

function loadPresets(): VideoChainPreset[] {
  try {
    const raw: unknown = JSON.parse(readScopedMirror(PRESETS_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .map((entry) => parseChainPreset(typeof entry === 'string' ? entry : JSON.stringify(entry)))
      .filter((preset): preset is VideoChainPreset => preset !== null);
  } catch (error) {
    ignoreCaughtError(
      'read video effects presets',
      error,
      'an unreadable saved preset list reads as empty',
    );
    return [];
  }
}

/**
 * Video slice 31 sidebar section (parity §34): named effects
 * catalogue, filter chain editor (order + per-filter bypass),
 * built-in/user presets, relative CPU cost and a before/after
 * split preview of the live adjustment filter.
 */
export function VideoEffectsSection() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [chain, setChainState] = useState<VideoChainEntry[]>(loadChain);
  const [presets, setPresets] = useState<VideoChainPreset[]>(loadPresets);
  const [presetName, setPresetName] = useState('');
  const [split, setSplit] = useState(50);
  const [brightness, setBrightness] = useState(0.2);
  const [saturation, setSaturation] = useState(1.6);
  const effects = useMemo(() => searchVideoEffects(query), [query]);
  const cost = useMemo(() => chainCost(chain), [chain]);
  const plan = splitPreviewPlan(split);
  const cssFilter = liveAdjustmentCssFilter({ brightness, saturation });

  const setChain = (next: VideoChainEntry[]) => {
    setChainState(next);
    writeScopedMirror(CHAIN_KEY, JSON.stringify(next));
  };
  const savePreset = () => {
    const name = presetName.trim() || t('video.effects.preset');
    const next = [...presets.filter((preset) => preset.name !== name), { name, entries: chain }];
    setPresets(next);
    writeScopedMirror(PRESETS_KEY, JSON.stringify(next.map(serialiseChainPreset)));
    setPresetName('');
  };

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Sparkles className="size-4" /> {t('video.effects.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.effects.intro')}</p>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('video.effects.search')}
        aria-label={t('video.effects.search')}
      />
      <div className="flex flex-col gap-1">
        {effects.map((effect) => (
          <div key={effect.id} className="flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">{effect.label}</span>
            <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
              {effect.ffmpeg} · {effect.live} · {effect.cpuCost}
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={`${t('video.effects.add')} ${effect.label}`}
                disabled={chain.some((entry) => entry.id === effect.id)}
                onClick={() => setChain(chainAdd(chain, effect.id))}
              >
                +
              </Button>
            </span>
          </div>
        ))}
        {effects.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('video.effects.empty')}</p>
        ) : null}
      </div>

      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('video.effects.chain')}
      </div>
      {chain.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('video.effects.chainEmpty')}</p>
      ) : (
        chain.map((entry, index) => (
          <div key={entry.id} className="flex items-center gap-1 text-xs text-muted-foreground">
            <span
              className={`min-w-0 flex-1 truncate ${entry.bypassed ? 'opacity-50 line-through' : ''}`}
            >
              {index + 1}. {entry.id}
            </span>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={`Move ${entry.id} up`}
              disabled={index === 0}
              onClick={() => setChain(chainMove(chain, entry.id, -1))}
            >
              ↑
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={`Move ${entry.id} down`}
              disabled={index === chain.length - 1}
              onClick={() => setChain(chainMove(chain, entry.id, 1))}
            >
              ↓
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={`${t('video.effects.bypass')} ${entry.id}`}
              onClick={() => setChain(chainToggleBypass(chain, entry.id))}
            >
              {entry.bypassed ? t('video.effects.enable') : t('video.effects.bypass')}
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={`${t('video.effects.remove')} ${entry.id}`}
              onClick={() => setChain(chainRemove(chain, entry.id))}
            >
              ×
            </Button>
          </div>
        ))
      )}
      <p className="text-xs text-muted-foreground">
        {t('video.effects.cost')}: {cost.units} · {cost.verdict} — {cost.note}
      </p>

      <div className="flex flex-wrap gap-1">
        {[...VIDEO_CHAIN_PRESETS, ...presets].map((preset) => (
          <Button
            key={preset.name}
            size="sm"
            variant="outline"
            onClick={() => setChain(normaliseChain(preset.entries))}
          >
            {preset.name}
          </Button>
        ))}
      </div>
      <div className="flex gap-1">
        <Input
          value={presetName}
          onChange={(event) => setPresetName(event.target.value)}
          placeholder={t('video.effects.presetName')}
          aria-label={t('video.effects.presetName')}
        />
        <Button size="sm" onClick={savePreset}>
          {t('video.effects.savePreset')}
        </Button>
      </div>

      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('video.effects.splitPreview')}
      </div>
      <div
        className="relative h-20 overflow-hidden rounded-md"
        role="img"
        aria-label={t('video.effects.splitPreview')}
      >
        <div
          className="absolute inset-0"
          style={{
            clipPath: plan.beforeClip,
            background: 'linear-gradient(90deg,#b91c1c,#f59e0b,#16a34a,#2563eb,#7c3aed)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            clipPath: plan.afterClip,
            filter: cssFilter,
            background: 'linear-gradient(90deg,#b91c1c,#f59e0b,#16a34a,#2563eb,#7c3aed)',
          }}
        />
      </div>
      <label className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="w-24 shrink-0">{t('video.effects.split')}</span>
        <input
          type="range"
          className="min-w-0 flex-1"
          min={0}
          max={100}
          step={1}
          value={split}
          aria-label={t('video.effects.split')}
          onChange={(event) => setSplit(Number(event.target.value))}
        />
        <span className="w-10 text-end tabular-nums">{plan.percent}%</span>
      </label>
      <label className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="w-24 shrink-0">{t('video.effects.brightness')}</span>
        <input
          type="range"
          className="min-w-0 flex-1"
          min={-1}
          max={1}
          step={0.05}
          value={brightness}
          aria-label={t('video.effects.brightness')}
          onChange={(event) => setBrightness(Number(event.target.value))}
        />
        <span className="w-10 text-end tabular-nums">{brightness.toFixed(2)}</span>
      </label>
      <label className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="w-24 shrink-0">{t('video.effects.saturation')}</span>
        <input
          type="range"
          className="min-w-0 flex-1"
          min={0}
          max={3}
          step={0.05}
          value={saturation}
          aria-label={t('video.effects.saturation')}
          onChange={(event) => setSaturation(Number(event.target.value))}
        />
        <span className="w-10 text-end tabular-nums">{saturation.toFixed(2)}</span>
      </label>
      <p className="text-xs text-muted-foreground">{t('video.effects.liveNote')}</p>
    </section>
  );
}
