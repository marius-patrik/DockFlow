import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatAbsoluteDateTime } from '@/lib/date-time/format-absolute-date-time';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { formatHistoryValue } from '@/lib/settings-history/format-history-value';
import { loadSettingsHistory } from '@/lib/settings-history/load-settings-history';
import type { SettingsChange } from '@/lib/settings-history/settings-history-types';

/**
 * Settings history/audit view (UX §15): newest first, source named,
 * one-click revert writes the previous value back through the form.
 * Recording happens at both save choke points (form persist +
 * `updateSettingsValues`); secret-looking keys never record.
 */
export function SettingsHistoryView({
  onRevert,
}: {
  onRevert: (key: string, value: unknown) => void;
}) {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<SettingsChange[]>(() => loadSettingsHistory());
  return (
    <div className="box-border w-full min-w-0 max-w-3xl space-y-3 px-6 pt-5 pb-10">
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
              key={`${entry.at}-${entry.key}-${JSON.stringify(entry.after)}`}
              className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
            >
              <div className="grid min-w-0 gap-0.5">
                <p className="truncate font-mono text-sm">{entry.key}</p>
                <p className="text-xs text-muted-foreground">
                  {formatAbsoluteDateTime(
                    entry.at,
                    getAccountLocale().locale,
                    getAccountLocale().timeZone,
                  )}{' '}
                  · {t(`settingsHistory.source.${entry.source}`, { defaultValue: entry.source })}
                  {entry.layer
                    ? ` · ${t(`settingsHistory.layer.${entry.layer}`, { defaultValue: entry.layer })}`
                    : ''}{' '}
                  · {formatHistoryValue(entry.before)} → {formatHistoryValue(entry.after)}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0"
                onClick={() => {
                  onRevert(entry.key, entry.before);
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
