import { Brain, ChevronRight } from '@dockflow/lib/components/AnimatedIcon';
import { Markdown } from './markdown';

export function ReasoningPart({
  text,
  streaming,
}: {
  text: string;
  streaming?: boolean | undefined;
}) {
  if (!text.trim()) return null;
  return (
    <details className="group" open={streaming || undefined}>
      <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground select-none">
        <Brain className="size-3.5" />
        {streaming ? 'Thinking…' : 'Thought'}
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
      </summary>
      <div className="mt-1.5 border-s-2 border-border ps-3 text-muted-foreground italic [&_*]:text-sm">
        <Markdown text={text} streaming={streaming} />
      </div>
    </details>
  );
}
