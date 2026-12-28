import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/**
 * The append control for chunked long lists (UX §10): names exactly
 * how many rows are still unmounted, so a partial list never reads
 * as the whole list. Keyboard-focusable like every other row action.
 */
export function ShowMoreRows({
  shown,
  total,
  onShowMore,
  className,
}: {
  shown: number;
  total: number;
  onShowMore: () => void;
  className?: string | undefined;
}) {
  const { t } = useTranslation();
  if (shown >= total) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className={className ?? 'h-7 w-full justify-start px-2 text-xs'}
      onClick={onShowMore}
    >
      {t('panelUx.showMoreRows', { shown, total })}
    </Button>
  );
}
