import { useTranslation } from 'react-i18next';
import type { MUSIC_COMMANDS, MusicShellCommand } from '@/lib/music-shell';
import { useKeyCommand } from '@/lib/use-key-command';

export function MusicCommandBinding({
  def,
  handlerRef,
}: {
  def: (typeof MUSIC_COMMANDS)[number];
  handlerRef: { current: (command: MusicShellCommand) => void };
}) {
  const { t } = useTranslation();
  useKeyCommand({
    id: def.id,
    label: t(def.labelKey),
    category: t('music.title'),
    defaultBinding: def.defaultBinding,
    handler: () => handlerRef.current(def.command),
  });
  return null;
}
