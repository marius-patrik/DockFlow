import { useTranslation } from 'react-i18next';
import { useWindowModeState } from '@/lib/layout';

/**
 * Slice 10: floating badge while modal move/resize mode owns the
 * keyboard, so the mode is never invisible. Theme vars only.
 */
export function WindowModeIndicator() {
  const { t } = useTranslation();
  const mode = useWindowModeState();
  if (!mode) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-10 left-1/2 z-50 -translate-x-1/2 rounded-full border px-3 py-1 text-xs shadow-(--toast-shadow)"
      style={{
        background: 'var(--window-overview-background, var(--popover))',
        borderColor: 'var(--window-snap-border, var(--border))',
        color: 'var(--popover-foreground)',
      }}
    >
      {t(mode.kind === 'move' ? 'windowManager.moveMode' : 'windowManager.resizeMode')}
      {' · '}
      {t('windowManager.windowModeHint')}
    </div>
  );
}
