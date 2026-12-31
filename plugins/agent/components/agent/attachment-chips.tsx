import { X } from '@dockflow/lib/components/AnimatedIcon';
import { Button } from '@dockflow/lib/components/ui/button';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { File as FileIcon } from 'lucide-react';
import type { Attachment } from './composer';

export function AttachmentChips({
  attachments,
  onRemove,
}: {
  attachments: Attachment[];
  onRemove: (index: number) => void;
}) {
  if (attachments.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {withContentKeys(attachments, (attachment) => attachment.url).map(
        ({ key, item: attachment }, index) => (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 py-1 pe-1 ps-2 text-xs"
          >
            {attachment.mediaType.startsWith('image/') ? (
              <img src={attachment.url} alt="" className="size-6 rounded object-cover" />
            ) : (
              <FileIcon className="size-3.5 shrink-0" />
            )}
            <span className="max-w-44 truncate">{attachment.name}</span>
            {attachment.size > 0 ? (
              <span className="text-muted-foreground">
                {(attachment.size / 1024).toFixed(0)} KB
              </span>
            ) : null}
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={`Remove ${attachment.name}`}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => onRemove(index)}
            >
              <X className="size-3.5" />
            </Button>
          </span>
        ),
      )}
    </div>
  );
}
