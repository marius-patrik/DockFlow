import { Button } from '@dockflow/lib/components/ui/button';
import { SMART_PLAYLIST_TEMPLATES } from '@dockflow/plugin-music/functions/music-smart-playlist';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function MusicSmartPlaylistTemplates({
  onCreate,
}: {
  onCreate: (templateId: string, name: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-medium text-muted-foreground">{t('music.smartTemplates')}</p>
      {SMART_PLAYLIST_TEMPLATES.map((template) => (
        <Button
          variant="ghost"
          size="default"
          key={template.id}
          type="button"
          onClick={() => onCreate(template.id, template.name)}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted"
        >
          <Sparkles className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{template.name}</span>
        </Button>
      ))}
    </div>
  );
}
