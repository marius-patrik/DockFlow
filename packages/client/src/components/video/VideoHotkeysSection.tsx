import { Keyboard } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { bindingFor } from '@/lib/binding-for';
import { formatBinding } from '@/lib/format-binding';
import { getBindingOverrides } from '@/lib/get-binding-overrides';
import { hotkeyConflicts } from '@/lib/hotkey-conflicts';
import { listCommands } from '@/lib/list-commands';
import { searchHotkeys } from '@/lib/search-hotkeys';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { VIDEO_HOTKEY_STATUS } from '@/lib/video-hotkeys';
import { whenClauseFor } from '@/lib/when-clause-for';

/**
 * Video slice 24 sidebar section (parity §27): searchable VLC hotkey
 * reference with live effective bindings from the keybinding registry
 * and a conflict readout against shell bindings. Rebinding itself
 * lives in Settings → Keybindings (one editor for every command).
 */
export function VideoHotkeysSection() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  useKeybindingsVersion();
  const entries = searchHotkeys(query);
  const conflicts = hotkeyConflicts(
    getBindingOverrides(),
    listCommands()
      .filter((command) => !command.id.startsWith('video.'))
      .map((command) => ({
        commandId: command.id,
        binding: bindingFor(command.id),
        whenClause: whenClauseFor(command.id) || undefined,
      })),
  );
  const hard = conflicts.filter((conflict) => conflict.kind === 'conflict');
  const scoped = conflicts.filter((conflict) => conflict.kind === 'scoped');
  return (
    <section aria-label={t('video.hotkeys.title')} className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Keyboard className="size-4" /> {t('video.hotkeys.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.hotkeys.scope')}</p>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('video.hotkeys.search')}
        aria-label={t('video.hotkeys.search')}
        className="h-7 text-xs"
      />
      <ul className="space-y-0.5">
        {entries.map((entry) => {
          const binding = bindingFor(entry.commandId) || entry.defaultBinding;
          return (
            <li key={entry.commandId} className="flex items-center gap-2 text-xs">
              <kbd className="min-w-14 shrink-0 rounded border bg-muted px-1 py-0.5 text-center font-mono text-caption">
                {entry.keyLabel && binding === entry.defaultBinding
                  ? entry.keyLabel
                  : formatBinding(binding)}
              </kbd>
              <span className="min-w-0 flex-1 truncate">{entry.label}</span>
              <span className="shrink-0 text-muted-foreground">{entry.group}</span>
            </li>
          );
        })}
      </ul>
      {entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('video.hotkeys.empty')}</p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {hard.length === 0
          ? t('video.hotkeys.noConflicts')
          : t('video.hotkeys.conflicts', {
              list: hard.map((conflict) => formatBinding(conflict.binding)).join(', '),
            })}
        {scoped.length > 0
          ? ` ${t('video.hotkeys.scoped', {
              list: scoped.map((conflict) => formatBinding(conflict.binding)).join(', '),
            })}`
          : ''}
      </p>
      {VIDEO_HOTKEY_STATUS.map((entry) => (
        <p key={entry.surface} className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{entry.surface}:</span> {entry.status}
        </p>
      ))}
    </section>
  );
}
