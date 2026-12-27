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
  const label =
    attention > 0
      ? `Setup: ${attention} item${attention === 1 ? '' : 's'} need attention`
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
              className="h-4 min-w-4 px-1 text-[10px]"
            >
              {attention}
            </Badge>
          ) : null}
        </Button>
      </Tip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="w-[calc(100vw-2rem)] gap-3 p-4 sm:max-w-(--setup-width)"
          style={{ borderRadius: 'var(--setup-radius)' }}
        >
          <DialogHeader className="gap-1">
            <DialogTitle className="text-[15px] tracking-tight">Setup</DialogTitle>
            <DialogDescription className="text-[13px]">
              Everything Dockflow needs, checked live. Each step opens its surface.
            </DialogDescription>
          </DialogHeader>
          <SetupChecklist />
          {status.data ? (
            <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
              {status.data.items
                .filter((item) => item.state === 'attention')
                .map((item) => (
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
