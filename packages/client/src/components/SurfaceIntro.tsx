import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { markSurfaceIntroSeen } from '@/lib/surface-intro/mark-surface-intro-seen';
import { parseSeenSurfaceIntros } from '@/lib/surface-intro/parse-seen-surface-intros';
import {
  SURFACE_INTRO_STORAGE_KEY,
  type SurfaceIntroId,
} from '@/lib/surface-intro/surface-intro-ids';

/**
 * First-open introduction for an advanced surface (UX phase 15, §1
 * progressive disclosure): one-line purpose, a safety note, a link
 * into the Help centre tour, and a dismiss-forever "Got it". Seen
 * state is per surface in localStorage; semantic theme tokens only,
 * so every profile restyles it as data.
 */
export function SurfaceIntro({ id }: { id: SurfaceIntroId }) {
  const { t } = useTranslation();
  const [seen, setSeen] = useState<SurfaceIntroId[]>(() =>
    parseSeenSurfaceIntros(
      typeof localStorage === 'undefined' ? null : readScopedMirror(SURFACE_INTRO_STORAGE_KEY),
    ),
  );
  if (seen.includes(id)) return null;

  const dismiss = () => {
    const next = markSurfaceIntroSeen(seen, id);
    setSeen(next);
    try {
      writeScopedMirror(SURFACE_INTRO_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage full/blocked: the intro stays dismissed for this mount.
    }
  };
  const learnMore = () => {
    window.dispatchEvent(new CustomEvent('dockflow:help', { detail: 'tour' }));
  };

  return (
    <div
      role="note"
      aria-label={t(`surfaceIntro.${id}.title`)}
      data-surface-intro={id}
      className="grid gap-1.5 rounded-lg border border-border bg-accent/40 p-3"
    >
      <p className="text-sm font-medium">{t(`surfaceIntro.${id}.title`)}</p>
      <p className="text-sm text-muted-foreground">{t(`surfaceIntro.${id}.purpose`)}</p>
      <p className="text-xs text-muted-foreground">{t(`surfaceIntro.${id}.safety`)}</p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button size="sm" className="h-7 text-xs" onClick={dismiss}>
          {t('surfaceIntro.gotIt')}
        </Button>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={learnMore}>
          {t('surfaceIntro.learnMore')}
        </Button>
      </div>
    </div>
  );
}
