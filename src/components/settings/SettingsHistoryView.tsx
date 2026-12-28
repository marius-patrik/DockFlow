import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatAbsoluteDateTime } from '@/lib/date-time/format-absolute-date-time';
import {
  formatHistoryValue,
  loadSettingsHistory,
  type SettingsHistoryEntry,
} from '@/lib/settings-history/settings-history';

/**
 * Settings history/audit view (UX §15): newest first, layer named,
 * one-click revert re-applies the previous value through the panel's
 * normal update path.
 */
export function SettingsHistoryView({
  onRevert,
}: {
  onRevert: (key: string, value: unknown) => void;
}) {
  const { t, i18n } = useTranslation();
  const [entries, setEntries] = useState<SettingsHistoryEntry[]>(loadSettingsHistory);
  return (
    <div className="mx-auto w-full max-w-3xl space-y-3 px-6 pt-5 pb-10">
      <div>
        <h3 className="text-sm font-medium">
          {t('settingsHistoryTitle', { defaultValue: 'Settings history' })}
        </h3>
        <p className="text-sm text-muted-foreground">
          {t('settingsHistoryHint', {
            defaultValue:
              'What changed in this browser, when, and by which layer. Revert re-applies the previous value.',
          })}
        </p>
      </div>
      {entries.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t('settingsHistoryEmpty', {
            defaultValue: 'No changes recorded yet — edit a setting and it will appear here.',
          })}
        </p>
      ) : (
        <ul className="grid gap-2">
          {entries.map((entry) => (
            <li
              key={`${entry.at}-${entry.key}-${JSON.stringify(entry.next)}`}
              className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
            >
              <div className="grid min-w-0 gap-0.5">
                <p className="truncate font-mono text-sm">{entry.key}</p>
                <p className="text-xs text-muted-foreground">
                  {formatAbsoluteDateTime(entry.at, i18n.language)} · {entry.layer} ·{' '}
                  {formatHistoryValue(entry.previous)} → {formatHistoryValue(entry.next)}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0"
                onClick={() => {
                  onRevert(entry.key, entry.previous);
                  setEntries(loadSettingsHistory());
                }}
              >
                {t('settingsHistoryRevert', { defaultValue: 'Revert' })}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
