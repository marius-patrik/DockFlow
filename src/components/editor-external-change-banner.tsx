import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/**
 * Conflict banner for a file changed on disk under a dirty buffer
 * (UX §20 Code editor, TODO row 57). Saving stays blocked until the
 * user picks: reload the disk version, keep the buffer (next save
 * overwrites), or compare both side by side first.
 */
export function EditorExternalChangeBanner({
  path,
  comparing,
  onReload,
  onKeepMine,
  onKeepBoth,
  onToggleCompare,
}: {
  path: string;
  comparing: boolean;
  onReload: () => void;
  onKeepMine: () => void;
  onKeepBoth: () => void;
  onToggleCompare: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 border-b border-border bg-muted px-3 py-2 text-sm"
    >
      <TriangleAlert className="size-4 shrink-0 text-destructive" aria-hidden />
      <span className="min-w-0 flex-1">
        <strong>{t('editorExternal.title')}</strong>{' '}
        <span className="text-muted-foreground">{t('editorExternal.body', { path })}</span>
      </span>
      <Button type="button" size="sm" variant="outline" onClick={onToggleCompare}>
        {comparing ? t('editorExternal.hideCompare') : t('editorExternal.compare')}
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={onKeepMine}>
        {t('editorExternal.keepMine')}
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={onKeepBoth}>
        {t('panelStates.conflictKeepBoth', { defaultValue: 'Keep both as a copy' })}
      </Button>
      <Button type="button" size="sm" onClick={onReload}>
        {t('editorExternal.reload')}
      </Button>
    </div>
  );
}
