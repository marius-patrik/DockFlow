import { Markdown } from '@dockflow/plugin-agent/components/agent/markdown';
import { useTranslation } from 'react-i18next';

/** Rendered markdown body; link clicks are intercepted by the panel. */
export function MarkdownBody({ text, empty }: { text: string; empty?: string }) {
  const { t } = useTranslation();
  if (!text.trim())
    return (
      <p className="text-sm text-muted-foreground italic">
        {empty ?? t('repository.noDescription')}
      </p>
    );
  return (
    <div className="min-w-0 text-sm break-words [&_img]:max-w-full">
      <Markdown text={text} />
    </div>
  );
}
