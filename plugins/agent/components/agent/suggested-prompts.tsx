import { Button } from '@dockflow/lib/components/ui/button';
import { suggestedPrompts } from '@dockflow/lib/panel-ux/suggested-prompts';
import { useTranslation } from 'react-i18next';
import { getAgentHost } from '../agent-host/get-agent-host';

/**
 * Suggested prompts for an empty conversation (UX §20, TODO row 63):
 * prompts match the attached context chips, generic starters otherwise.
 * Picking one fills the composer draft for review — it never sends.
 */
export function SuggestedPrompts({ onPick }: { onPick: (prompt: string) => void }) {
  const { t } = useTranslation();
  const chips = getAgentHost().contextBus((state) => state.chips);
  const prompts = suggestedPrompts(chips.map((chip) => chip.kind));
  return (
    <div className="flex flex-col items-center gap-2">
      <p className="text-xs text-muted-foreground">{t('panelUx.suggestedTitle')}</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {prompts.map((key) => {
          const prompt = t(`panelUx.suggested.${key}`);
          return (
            <Button
              key={key}
              size="sm"
              variant="outline"
              className="h-auto min-w-0 shrink py-1 text-start whitespace-normal"
              onClick={() => onPick(prompt)}
            >
              {prompt}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
