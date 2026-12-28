import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { loadSettingsHistory } from '@/lib/settings-history/settings-history-store';
import type { SettingsChange } from '@/lib/settings-history/settings-history-types';

function formatValue(value: unknown): string {
  if (value === undefined) return '—';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}

/** Settings history/audit (UX §15): what changed, when, from where —
 * one-click revert writes the previous value back through the form. */
export function SettingsHistoryView({
  onRevert,
}: {
  onRevert: (key: string, value: unknown) => void;
}) {
  const { t, i18n } = useTranslation();
  const [history, setHistory] = useState<SettingsChange[]>(() => loadSettingsHistory());
  if (history.length === 0) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        {t('settingsHistory.empty', {
          defaultValue: 'No setting changes recorded yet. Changes you make will appear here.',
        })}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-1 p-3">
      {history.map((change) => (
        <li
          key={`${change.at}-${change.key}-${JSON.stringify(change.after)}`}
          className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm"
        >
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{change.key}</div>
            <div className="truncate text-xs text-muted-foreground">
              {formatValue(change.before)} → {formatValue(change.after)} ·{' '}
              {new Date(change.at).toLocaleString(i18n.language)} ·{' '}
              {t(`settingsHistory.source.${change.source}`, { defaultValue: change.source })}
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onRevert(change.key, change.before);
              setHistory(loadSettingsHistory());
            }}
          >
            {t('settingsHistory.revert', { defaultValue: 'Revert' })}
          </Button>
        </li>
      ))}
    </ul>
  );
}
