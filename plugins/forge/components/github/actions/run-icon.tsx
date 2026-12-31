import { CheckCircle2, LoaderCircle, PlayCircle, XCircle } from 'lucide-react';

export function RunIcon({
  status,
  conclusion,
}: {
  status: string | null;
  conclusion: string | null;
}) {
  if (status !== 'completed') return <LoaderCircle className="size-4 animate-spin text-warning" />;
  if (conclusion === 'success') return <CheckCircle2 className="size-4 text-success" />;
  if (conclusion === 'failure' || conclusion === 'timed_out')
    return <XCircle className="size-4 text-destructive" />;
  return <PlayCircle className="size-4 text-muted-foreground" />;
}
