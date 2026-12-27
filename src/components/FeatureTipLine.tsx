import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { parseFeatureTipState } from '@/lib/feature-tips/parse-feature-tip-state';
import { pickFeatureTip } from '@/lib/feature-tips/pick-feature-tip';
import {
  dismissFeatureTip,
  markFeatureTipShown,
  optOutFeatureTips,
} from '@/lib/feature-tips/update-feature-tip-state';
import { runCommandById } from '@/lib/keybindings';
import { openPanel, type PanelId } from '@/lib/layout';

const STORAGE_KEY = 'dockflow-feature-tips-v1';

function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function loadState() {
  try {
    return parseFeatureTipState(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseFeatureTipState(null);
  }
}

/**
 * Feature discovery rotation (UX phase 22, §2): one subtle
 * "did you know" line in the returning-user launchpad — at most one
 * tip per day, dismissible forever, opt-out in place, never modal.
 * Semantic theme tokens only, so every profile restyles it as data.
 */
export function FeatureTipLine({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t } = useTranslation();
  const [today] = useState(() => localDay(new Date()));
  const [state, setState] = useState(loadState);
  const tip = pickFeatureTip(state, today);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage unavailable (private mode): the tip still shows once.
    }
  }, [state]);

  useEffect(() => {
    if (tip) setState((current) => markFeatureTipShown(current, tip.id, today));
  }, [tip, today]);

  if (!tip) return null;

  const tryIt = () => {
    const { destination } = tip;
    if (destination.kind === 'palette') onOpenPalette();
    else if (destination.kind === 'panel') openPanel(destination.panelId as PanelId);
    else runCommandById(destination.commandId);
  };

  return (
    <div
      data-feature-tip={tip.id}
      className="pointer-events-auto flex max-w-2xl flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted-foreground"
    >
      <span className="font-medium text-foreground">{t('featureTip.heading')}</span>
      <span className="text-balance">{t(`featureTip.${tip.id}`)}</span>
      <Button variant="ghost" size="sm" onClick={tryIt}>
        {t('featureTip.tryIt')}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setState((current) => dismissFeatureTip(current, tip.id))}
      >
        {t('featureTip.dismiss')}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setState((current) => optOutFeatureTips(current))}
      >
        {t('featureTip.optOut')}
      </Button>
    </div>
  );
}
