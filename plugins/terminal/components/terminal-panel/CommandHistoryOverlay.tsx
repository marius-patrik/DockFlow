import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { filterCommandHistory } from '@dockflow/plugin-terminal/functions/terminal-history/record-command-history';
import { Play, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Command history search (Terminal UX P1): filter the account's
 * submitted commands, insert one into the terminal (Enter / click) or
 * run it immediately (play button). Arrow keys move the selection.
 */
export function CommandHistoryOverlay({
  history,
  onInsert,
  onRun,
  onClose,
}: {
  history: string[];
  onInsert: (command: string) => void;
  onRun: (command: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const matches = useMemo(
    () => filterCommandHistory(history, query).slice(0, 50),
    [history, query],
  );
  const active = Math.min(selected, Math.max(0, matches.length - 1));

  return (
    <div className="absolute top-3 left-1/2 z-10 flex max-h-[70%] w-[min(34rem,92%)] -translate-x-1/2 flex-col rounded-(--popover-radius) border bg-popover/95 text-popover-foreground shadow-(--popover-shadow) backdrop-blur">
      <div className="flex items-center gap-1 border-b px-2 py-1.5">
        <Input
          className="h-7 min-w-0 flex-1 text-xs"
          ref={(element) => element?.focus()}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelected(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setSelected(Math.min(active + 1, matches.length - 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setSelected(Math.max(active - 1, 0));
            } else if (event.key === 'Enter') {
              const command = matches[active];
              if (command) onInsert(command);
            } else if (event.key === 'Escape') {
              onClose();
            }
          }}
          placeholder={t('terminalPanel.historyPlaceholder')}
          aria-label={t('terminalPanel.history')}
        />
        <Button
          variant="ghost"
          size="icon-xs"
          type="button"
          aria-label={t('terminalPanel.close')}
          onClick={onClose}
          className="flex size-6 shrink-0 items-center justify-center rounded-(--radius-inner-md) hover:bg-accent"
        >
          <X className="size-3.5" />
        </Button>
      </div>
      <div
        role="listbox"
        aria-label={t('terminalPanel.history')}
        className="min-h-0 overflow-y-auto p-1"
      >
        {matches.length === 0 ? (
          <p className="px-2 py-3 text-xs text-muted-foreground">
            {history.length === 0
              ? t('terminalPanel.historyEmpty')
              : t('terminalPanel.historyNoMatch')}
          </p>
        ) : (
          matches.map((command, index) => (
            <div
              key={command}
              data-selected={index === active || undefined}
              data-highlight-active={index === active || undefined}
              className="group flex items-center gap-1 rounded-(--radius-inner-md) px-2 py-1"
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={`${t('terminalPanel.historyInsert')}: ${command}`}
                onMouseEnter={() => setSelected(index)}
                onFocus={() => setSelected(index)}
                onClick={() => onInsert(command)}
                className="min-w-0 flex-1 truncate text-start font-mono text-xs"
              >
                {command}
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                type="button"
                aria-label={t('terminalPanel.historyRun')}
                onClick={() => onRun(command)}
                className="flex size-6 shrink-0 items-center justify-center rounded-md opacity-0 group-hover:opacity-100 hover:bg-background focus-visible:opacity-100"
              >
                <Play className="size-3.5" />
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
