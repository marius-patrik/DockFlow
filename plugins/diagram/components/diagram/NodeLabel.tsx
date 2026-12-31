import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { cn } from 'cn';

export function NodeLabel({
  label,
  draft,
  setDraft,
  editing,
  fontSize,
  color,
  bold,
  onCommit,
  onCancel,
}: {
  label: string;
  draft: string;
  setDraft: (value: string) => void;
  editing: boolean;
  fontSize?: number | undefined;
  color?: string | undefined;
  bold?: boolean | undefined;
  onCommit: () => void;
  onCancel: () => void;
}) {
  if (editing) {
    return (
      <Textarea
        ref={(element) => {
          if (element && document.activeElement !== element) element.focus();
        }}
        aria-label="Node label"
        className="nodrag nopan w-full resize-none rounded border border-ring bg-background px-1 py-0.5 text-center outline-none"
        style={{ fontSize: fontSize ?? 13 }}
        rows={Math.max(1, draft.split('\n').length)}
        value={draft}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={onCommit}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onCommit();
          } else if (event.key === 'Escape') {
            onCancel();
          }
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      />
    );
  }
  return (
    <span
      className={cn('whitespace-pre-wrap break-words leading-compact', bold && 'font-medium')}
      style={{ fontSize: fontSize ?? 13, color: color ?? 'var(--foreground)' }}
    >
      {label}
    </span>
  );
}
