/**
 * setup-status shell element (docs/plans/setup-state.md): badges the
 * number of setup items needing attention; click opens the checklist.
 */
import { ListChecks } from 'lucide-react';
import { useState } from 'react';
import { SetupChecklist, useSetupStatus } from '@/components/SetupChecklist';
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

export function SetupStatusElement() {
  const [open, setOpen] = useState(false);
  const status = useSetupStatus();
  const attention = status.data?.attention ?? 0;
  // Attention items the checklist steps already cover are not repeated;
  // the rest get one quiet line of labels, no detail paragraphs.
  const extraAttention = (status.data?.items ?? [])
    .filter(
      (item) => item.state === 'attention' && !['account', 'github', 'chat'].includes(item.id),
    )
    .map((item) => item.label);
  const extraAttention = (status.data?.items ?? []).filter(
    (item) => item.state === 'attention' && !['account', 'github', 'chat'].includes(item.id),
  );
  const label =
    attention > 0
      ? `Setup: ${attention} item${attention === 1 ? '' : 's'} need attention`
      : 'Setup complete';
  // Attention items the checklist steps already cover are not repeated;
  // the rest get one quiet line each below the checklist.
  const extraAttention = (status.data?.items ?? []).filter(
    (item) => item.state === 'attention' && !['account', 'github', 'chat'].includes(item.id),
  );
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
              className="h-4 min-w-4 px-1 text-[10px]"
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
          <SetupChecklist embedded />
            <ul
              className="flex flex-col gap-2 text-base leading-relaxed"
              style={{ color: 'var(--setup-hint-foreground)' }}
            >
              {extraAttention.map((item) => (
                <li key={item.id}>
                  <span className="font-medium text-foreground">{item.label}:</span> {item.detail}
                </li>
              ))}
            </ul>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
