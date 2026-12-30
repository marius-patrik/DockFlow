import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { unseenWhatsNew } from '@/lib/help/unseen-whats-new';
import { WHATS_NEW } from '@/lib/help/whats-new';

const STORAGE_KEY = 'dockflow.whatsNewSeen.v1';

/**
 * On-update what's-new prompt (UX §16, TODO row 51): when entries
 * arrived since the last visit, one toast names the count and its
 * action opens Help → What's new (deep links per entry live there).
 * First run seeds silently; the seen key advances either way, so
 * the prompt fires once per update, never per reload.
 */
export function useWhatsNewPrompt(): void {
  const { t } = useTranslation();
  const prompted = useRef(false);
  useEffect(() => {
    if (prompted.current) return;
    prompted.current = true;
    let stored: string | null = null;
    try {
      stored = readScopedMirror(STORAGE_KEY);
    } catch (error) {
      ignoreCaughtError(
        'use whats new prompt',
        error,
        'stored prompt state may be unavailable; skip the prompt',
      );
      return;
    }
    const verdict = unseenWhatsNew(WHATS_NEW, stored);
    try {
      writeScopedMirror(STORAGE_KEY, verdict.seenKey);
    } catch {
      // Storage unavailable: prompt stays best-effort.
    }
    if (verdict.kind !== 'unseen') return;
    toast.add({
      title: t('help.whatsNewPromptTitle', { count: verdict.unseen.length }),
      description: verdict.unseen[0]?.surface,
      actionProps: {
        children: t('help.whatsNewPromptAction'),
        onClick: () =>
          window.dispatchEvent(
            new CustomEvent('dockflow:help', { detail: { section: 'whats-new' } }),
          ),
      },
    });
  }, [t]);
}
