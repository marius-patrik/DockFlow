import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';

export function SecuritySectionScroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 min-w-0 flex-1">
      <div className="grid gap-3 p-3">{children}</div>
    </ScrollArea>
  );
}
