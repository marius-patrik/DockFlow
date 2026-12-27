import { useTranslation } from 'react-i18next';

/**
 * One subtle line above the composer when a saved draft was
 * recovered (UX phase 27) — restored work is visible, not magic.
 * Disappears on the first edit or send (the hook owns that state).
 */
export function DraftRestoredNotice({ restored }: { restored: boolean }) {
  const { t } = useTranslation();
  if (!restored) return null;
  return (
    <p role="status" className="px-4 pb-1 text-xs text-muted-foreground">
      {t('draftRestored')}
    </p>
  );
}
