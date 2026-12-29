import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/**
 * The one "recovered input" notice for form-recovery surfaces
 * (UX §12): restored fields are announced, never silently
 * resurrected, and discarding them is one click.
 */
export function FormRecoveredNotice({
  restored,
  onDiscard,
}: {
  restored: boolean;
  onDiscard: () => void;
}) {
  const { t } = useTranslation();
  if (!restored) return null;
  return (
    <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
      {t('formRecovered')}
      <Button variant="ghost" size="sm" className="h-6 px-1 text-xs" onClick={onDiscard}>
        {t('formRecoveredDiscard')}
      </Button>
    </p>
  );
}
