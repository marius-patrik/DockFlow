/**
 * setup-status shell element (.agents/notes/requirements/setup-state.md): badges the
 * number of setup items needing attention; click opens the checklist.
 */
import { ListChecks } from 'lucide-react';
import { useEffect, useState } from 'react';
import { loadSetupChecklistDone } from '@/components/load-setup-checklist-done';
import { SETUP_CHECKLIST_CHANGED_EVENT } from '@/components/SetupChecklist';
import { SetupChecklist } from '@/components/setup-checklist';
import { Tip } from '@/components/Tip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSetupStatus } from '@/components/use-setup-status';
import { setupChecklistRemaining } from '@/lib/setup-checklist-remaining';

export function SetupStatusElement() {
  const [open, setOpen] = useState(false);
  const status = useSetupStatus();
  const [localDone, setLocalDone] = useState<string[]>(loadSetupChecklistDone);
  useEffect(() => {
    const refresh = () => setLocalDone(loadSetupChecklistDone());
    window.addEventListener(SETUP_CHECKLIST_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(SETUP_CHECKLIST_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  // Badge = checklist steps remaining (same done-logic the checklist
  // renders), so a finished checklist shows no badge. Extra server
  // items (vault/backup/social) stay an informational line below.
  const attention = status.data ? setupChecklistRemaining(localDone, status.data.items) : 0;
  // Attention items the checklist steps already cover are not repeated;
  // the rest get one quiet line of labels, no detail paragraphs.
  const extraAttention = (status.data?.items ?? [])
    .filter(
      (item) => item.state === 'attention' && !['account', 'github', 'agent'].includes(item.id),
    )
    .map((item) => item.label);
  const label =
    attention > 0
      ? `Setup: ${attention} step${attention === 1 ? '' : 's'} remaining`
      : 'Setup complete';
  return (
    <>
      <Tip content={label}>
        <Button
          variant="ghost"
          size="sm"
          className="relative h-7 gap-1 px-1.5"
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <ListChecks className="size-4" />
          {attention > 0 ? (
            <Badge
              variant="secondary"
              data-status-segment="attention"
              className="h-4 min-w-4 px-1 text-mini"
            >
              {attention}
            </Badge>
          ) : null}
        </Button>
      </Tip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="w-[calc(100vw-2rem)] gap-5 p-6 sm:max-w-(--setup-width) sm:p-7"
          style={{ borderRadius: 'var(--setup-radius)' }}
        >
          <DialogHeader>
            <DialogTitle>Setup</DialogTitle>
            <DialogDescription>
              Everything Dockflow needs, checked live. Each step opens its surface.
            </DialogDescription>
          </DialogHeader>
          <SetupChecklist embedded dismissible={false} />
          {extraAttention.length > 0 ? (
            <p className="text-sm" style={{ color: 'var(--setup-hint-foreground)' }}>
              Also needs attention: {extraAttention.join(' · ')}
            </p>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
