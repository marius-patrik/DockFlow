import { ShieldAlert } from 'lucide-react';

export function SecurityUnavailable({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="grid justify-items-start gap-1 px-2 py-3">
      <ShieldAlert className="size-5 text-muted-foreground" />
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}
