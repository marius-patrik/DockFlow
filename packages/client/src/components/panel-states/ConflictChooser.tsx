import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { ConflictChoice } from '@/lib/panel-states/resolve-conflict-choice';

/**
 * Conflict surface (UX §3): both versions side by side with their
 * timestamps, and the user chooses — visible content never resolves
 * by silent last-writer-wins.
 */
export function ConflictChooser(props: {
  title: string;
  mineSummary?: string | undefined;
  theirsSummary?: string | undefined;
  mineHeading?: string | undefined;
  theirsHeading?: string | undefined;
  allowKeepBoth?: boolean | undefined;
  mineAt?: string | undefined;
  theirsAt?: string | undefined;
  onChoose: (choice: ConflictChoice) => void;
}) {
  const { t } = useTranslation();
  const versions = [
    {
      choice: 'mine' as const,
      heading: props.mineHeading ?? t('panelStates.conflictMine', { defaultValue: 'Your version' }),
      summary: props.mineSummary,
      at: props.mineAt,
      action: t('panelStates.conflictKeepMine', { defaultValue: 'Keep mine' }),
    },
      choice: 'theirs' as const,
      heading:
        props.theirsHeading ?? t('panelStates.conflictTheirs', { defaultValue: 'Other version' }),
      summary: props.theirsSummary,
      at: props.theirsAt,
      action: t('panelStates.conflictUseTheirs', { defaultValue: 'Use other version' }),
  ];
  return (
    <div data-panel-state="conflict" className="flex flex-col gap-3 p-4" role="alert">
      <p className="text-sm font-medium">{props.title}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {versions.map((version) => (
          <div key={version.choice} className="flex flex-col gap-2 rounded-xl border p-3">
            <p className="text-sm font-medium">
              {version.heading}
              {version.at ? (
                <span className="ms-2 text-xs font-normal text-muted-foreground">{version.at}</span>
              ) : null}
            </p>
            {version.summary ? (
              <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {version.summary}
              </p>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => props.onChoose(version.choice)}>
              {version.action}
            </Button>
          </div>
        ))}
      </div>
      {props.allowKeepBoth === false ? null : (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => props.onChoose('keep-both')}
        >
          {t('panelStates.conflictKeepBoth', { defaultValue: 'Keep both as a copy' })}
        </Button>
      )}
    </div>
  );
}
/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell closure enabling cad components/panel extraction). Import from
 * '@dockflow/lib/components/panel-states/ConflictChooser' in new code. */
export * from '@dockflow/lib/components/panel-states/ConflictChooser';
