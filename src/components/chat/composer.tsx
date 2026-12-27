import type { FileUIPart } from 'ai';
import { File as FileIcon } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { X } from '@/components/AnimatedIcon';
import { type ComposerStatus, PromptComposer } from '@/components/hairline/prompt-composer';
import { toast } from '@/components/ui/toast';
import { useOmnibarSubmitBridge } from '@/lib/omnibar';

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export interface Attachment {
  name: string;
  mediaType: string;
  url: string;
  size: number;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

/** Attachment state for the composer: 10 MB cap, data-URL file parts. */
export function useAttachments() {
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  const addFiles = async (files: File[]) => {
    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        toast.add({
          title: `${file.name} is too large`,
          description: 'Attachments are capped at 10 MB.',
        });
        continue;
      }
      try {
        const url = await readAsDataUrl(file);
        setAttachments((current) => [
          ...current,
          {
            name: file.name,
            mediaType: file.type || 'application/octet-stream',
            url,
            size: file.size,
          },
        ]);
      } catch (error) {
        toast.add({
          title: `Could not attach ${file.name}`,
          description: error instanceof Error ? error.message : undefined,
        });
      }
    }
  };

  return {
    attachments,
    addFiles: (files: File[]) => void addFiles(files),
    remove: (index: number) =>
      setAttachments((current) => current.filter((_, entry) => entry !== index)),
    clear: () => setAttachments([]),
    setFromParts: (parts: Array<Record<string, unknown>>) =>
      setAttachments(
        parts
          .filter((part) => part.type === 'file' && typeof part.url === 'string' && part.url)
          .map((part) => ({
            name: typeof part.filename === 'string' ? part.filename : 'attachment',
            mediaType:
              typeof part.mediaType === 'string' ? part.mediaType : 'application/octet-stream',
            url: part.url as string,
            size: 0,
          })),
      ),
    fileParts: attachments.map(
      (attachment): FileUIPart => ({
        type: 'file',
        mediaType: attachment.mediaType,
        filename: attachment.name,
        url: attachment.url,
      }),
    ),
  };
}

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
      {attachments.map((attachment, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: attachments are positional
          key={index}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 py-1 pr-1 pl-2 text-xs"
        >
          {attachment.mediaType.startsWith('image/') ? (
            <img src={attachment.url} alt="" className="size-6 rounded object-cover" />
          ) : (
            <FileIcon className="size-3.5 shrink-0" />
          )}
          <span className="max-w-44 truncate">{attachment.name}</span>
          {attachment.size > 0 ? (
            <span className="text-muted-foreground">{(attachment.size / 1024).toFixed(0)} KB</span>
          ) : null}
          <button
            type="button"
            aria-label={`Remove ${attachment.name}`}
            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => onRemove(index)}
          >
            <X className="size-3.5" />
          </button>
        </span>
      ))}
    </div>
  );
}

export interface ChatComposerProps {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onStop?: () => void;
  status?: ComposerStatus;
  placeholder?: string;
  disabled?: boolean;
  disabledReason?: ReactNode;
  attachments?: ReturnType<typeof useAttachments>;
  toolbar?: ReactNode;
  autoFocus?: boolean;
}

/** Hairline PromptComposer wired with attachment chips. */
export function ChatComposer({
  value,
  onValueChange,
  onSubmit,
  onStop,
  status = 'ready',
  placeholder,
  disabled,
  disabledReason,
  attachments,
  toolbar,
  autoFocus,
}: ChatComposerProps) {
  // The omnibar chat input submits through this composer (active view wins).
  useOmnibarSubmitBridge('chat', disabled ? null : onSubmit);
  return (
    <div
      className="shrink-0 px-3 pt-1 pb-3"
      onPaste={(event) => {
        const files = [...event.clipboardData.files];
        if (files.length > 0 && attachments) {
          event.preventDefault();
          attachments.addFiles(files);
        }
      }}
    >
      <div className="mx-auto w-full max-w-3xl">
        <PromptComposer
          value={value}
          onValueChange={onValueChange}
          onSubmit={onSubmit}
          onStop={onStop}
          status={status}
          placeholder={placeholder}
          disabled={disabled}
          disabledReason={disabledReason}
          onFilesSelected={attachments?.addFiles}
          attachments={
            attachments ? (
              <AttachmentChips
                attachments={attachments.attachments}
                onRemove={attachments.remove}
              />
            ) : undefined
          }
          toolbar={toolbar}
          allowEmpty={(attachments?.attachments.length ?? 0) > 0}
          autoFocus={autoFocus}
        />
      </div>
    </div>
  );
}

/**
 * Scrollable message column that sticks to the bottom while streaming,
 * unless the user has scrolled up to read history.
 */
export function MessageScroll({
  children,
  stickKey,
}: {
  children: ReactNode;
  /** Changes whenever content grows (message count / streamed length). */
  stickKey: string | number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);

  // biome-ignore lint/correctness/useExhaustiveDependencies: stickKey is the growth signal
  useEffect(() => {
    const element = ref.current;
    if (element && stuck.current) element.scrollTop = element.scrollHeight;
  }, [stickKey]);

  useEffect(() => {
    const element = ref.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, []);

  return (
    <div
      ref={ref}
      className="min-h-0 flex-1 overflow-y-auto"
      onScroll={(event) => {
        const element = event.currentTarget;
        stuck.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
      }}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-4">{children}</div>
    </div>
  );
}
