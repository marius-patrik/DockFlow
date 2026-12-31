import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { X } from '@dockflow/lib/components/AnimatedIcon';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { makeContextItem, renderContextItems } from '@dockflow/lib/context-bus-core';
import type { ContextTargetType } from '@dockflow/lib/context-target';
import { useOmnibarSubmitBridge } from '@dockflow/lib/omnibar';
import { decideComposerEnter } from '@dockflow/lib/send-key/decide-composer-enter';
import { resolveSendKeyMode } from '@dockflow/lib/send-key/resolve-send-key-mode';
import { useSetting } from '@dockflow/lib/settings';
import { getToolbarFocus } from '@dockflow/lib/toolbar-focus';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import type { FileUIPart } from 'ai';
import { File as FileIcon, Plus } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type AgentAttachment,
  PERSISTED_ATTACHMENT_MAX_CHARS,
} from '../../functions/agent-attachments/agent-attachment-types';
import {
  readPersistedAttachments,
  writePersistedAttachments,
} from '../../functions/agent-attachments/persisted-attachments-storage';
import type { AgentComposerStatus } from '../agent-host/agent-host-types';
import { getAgentHost } from '../agent-host/get-agent-host';
import { VoiceDictation } from './voice-dictation';

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type Attachment = AgentAttachment;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

/** Attachment state for the composer: 10 MB cap, data-URL file parts. */
export function useAttachments(draftId?: string) {
  const { t } = useTranslation();
  const [attachments, setAttachments] = useState<Attachment[]>(() =>
    draftId ? readPersistedAttachments(draftId) : [],
  );
  // Persist beside the draft text so panel close / reload restores
  // attachments too; send/clear writes the empty list through, so a
  // sent file can never resurrect. Oversize sets parse down to the
  // persistence cap in storage and stay session-only in memory.
  const firstPersist = useRef(true);
  useEffect(() => {
    if (!draftId) return;
    if (firstPersist.current) {
      firstPersist.current = false;
      return;
    }
    writePersistedAttachments(draftId, attachments);
  }, [attachments, draftId]);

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
        if (draftId && url.length > PERSISTED_ATTACHMENT_MAX_CHARS) {
          toast.add({
            title: t('panelUx.attachmentSessionOnly', { name: file.name }),
            description: t('panelUx.attachmentSessionOnlyDescription'),
          });
        }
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

/** Context-bus chips: label, kind, remove, expand exact rendered preview. */
export function ContextChips() {
  const chips = getAgentHost().contextBus((state) => state.chips);
  const removeChip = getAgentHost().contextBus((state) => state.removeChip);
  const hydrateChips = getAgentHost().contextBus((state) => state.hydrateChips);
  const [expanded, setExpanded] = useState<string | null>(null);
  // Chips persist per account like the draft text: restore on mount
  // so panel close / reload never silently drops attached context.
  useEffect(() => hydrateChips(), [hydrateChips]);
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5 pb-1.5">
      <div className="flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <span
            key={chip.id}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 py-1 pe-1 ps-2 text-xs"
          >
            <Button
              variant="plain"
              size="none"
              type="button"
              className="max-w-52 truncate"
              onClick={() => setExpanded(expanded === chip.id ? null : chip.id)}
            >
              {chip.label} <span className="text-muted-foreground">[{chip.kind}]</span>
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={`Remove ${chip.label}`}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => removeChip(chip.id)}
            >
              <X className="size-3.5" />
            </Button>
          </span>
        ))}
      </div>
      {expanded ? (
        <pre className="max-h-48 overflow-auto rounded-md border border-border bg-muted/30 p-2 text-caption whitespace-pre-wrap">
          {renderContextItems(chips.filter((chip) => chip.id === expanded))}
        </pre>
      ) : null}
    </div>
  );
}

/** Destination picker: Agent / Assistant / Agent (last used persists). */
export function ContextDestinationPicker() {
  const destination = getAgentHost().contextBus((state) => state.destination);
  const setDestination = getAgentHost().contextBus((state) => state.setDestination);
  const chips = getAgentHost().contextBus((state) => state.chips);
  if (chips.length === 0) return null;
  return (
    <ChoiceSelect
      aria-label="Context destination"
      className="h-7 rounded-md border border-border bg-background px-1.5 text-xs"
      value={destination.kind}
      onValueChange={(event) => setDestination({ kind: event as 'agent' | 'assistant' | 'acp' })}
    >
      <option value="assistant">Send to Assistant</option>
      <option value="agent">Send to Agent</option>
      <option value="acp">Send to Agent</option>
    </ChoiceSelect>
  );
}

export interface AgentComposerProps {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onStop?: () => void;
  status?: AgentComposerStatus;
  placeholder?: string;
  disabled?: boolean;
  disabledReason?: ReactNode;
  attachments?: ReturnType<typeof useAttachments>;
  toolbar?: ReactNode;
  autoFocus?: boolean;
}

/** Hairline PromptComposer wired with attachment chips. */
export function AgentComposer({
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
}: AgentComposerProps) {
  const PromptComposer = getAgentHost().hairline.promptComposer;
  // The omnibar agent input submits through this composer (active view wins).
  useOmnibarSubmitBridge('agent', disabled ? null : onSubmit);
  const client = getAgentHost().useAgentClient();
  const composerLayout = useSetting<string>('agent.composerLayout');
  const sendKeyMode = resolveSendKeyMode(useSetting<string>('agent.sendKey'));
  const addChips = getAgentHost().contextBus((state) => state.addChips);
  const pendingMessage = getAgentHost().contextBus((state) => state.pendingMessage);
  const setPendingMessage = getAgentHost().contextBus((state) => state.setPendingMessage);
  // Send actions (create-PR draft, failing checks, branch-from-issue)
  // prefill the instruction alongside their chips.
  useEffect(() => {
    if (pendingMessage && !value) {
      onValueChange(pendingMessage);
      setPendingMessage(null);
    }
  }, [pendingMessage, value, onValueChange, setPendingMessage]);
  const [mentionFiles, setMentionFiles] = useState<string[]>([]);
  const mentionQuery = /(?:^|\s)@([\w./-]*)$/.exec(value)?.[1];
  useEffect(() => {
    if (mentionQuery === undefined) {
      setMentionFiles([]);
      return;
    }
    const query = mentionQuery;
    if (['selection', 'diff', 'terminal', 'page'].includes(query)) {
      setMentionFiles([`@${query}`]);
      return;
    }
    // Caret path (§10): typing echoes locally at once; the mention
    // search debounces off the keystroke path, previous results stay
    // visible while it runs, and stale answers never land.
    let cancelled = false;
    const timer = setTimeout(() => {
      void client.context.mentions
        .query({ query })
        .then((result) => {
          if (!cancelled) setMentionFiles(result.files.slice(0, 8));
        })
        .catch((error) => {
          ignoreCaughtError(
            'load mention suggestions',
            error,
            'a failed lookup leaves the suggestion list empty and typing retries',
          );
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mentionQuery, client]);
  const pickSpecialMention = async (kind: string) => {
    onValueChange(value.replace(/(?:^|\s)@[\w./-]*$/, ' '));
    setMentionFiles([]);
    try {
      if (kind === 'diff') {
        const captured = await client.context.capture.mutate({ kind: 'diff' });
        addChips(captured.items);
        return;
      }
      const focus = getToolbarFocus();
      if (!focus) {
        toast.add({ title: `No current @${kind} — focus it in its panel first` });
        return;
      }
      const items = await getAgentHost().captureContext({
        type: focus.type as ContextTargetType,
        label: focus.label,
        panelId: focus.panelId,
        payload: {},
        element: null,
      });
      if (items.length === 0) toast.add({ title: `Nothing captured for @${kind}` });
      else addChips(items);
    } catch (error) {
      toast.add({
        title: `Could not capture @${kind}`,
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };
  const pickMention = (file: string) => {
    if (file.startsWith('@')) {
      fireAndForget('pick special mention', pickSpecialMention(file.slice(1)));
      return;
    }
    addChips([
      makeContextItem({
        kind: 'file',
        label: file.split('/').pop() ?? file,
        source: { panelId: 'agent', targetType: 'mention' },
        ref: { path: file },
        body: '',
      }),
    ]);
    onValueChange(value.replace(/(?:^|\s)@[\w./-]*$/, ' '));
    setMentionFiles([]);
  };
  return (
    <div
      data-agent-composer
      data-agent-composer-layout={composerLayout === 'inline' ? 'inline' : 'stacked'}
      className="shrink-0 px-3 pt-1 pb-3"
      onKeyDownCapture={(event) => {
        // Send-key gate (UX phase 28): a newline decision stops the
        // vendor composer's Enter-to-send and lets the textarea
        // insert the line; send falls through to its submit path.
        if (!(event.target instanceof HTMLTextAreaElement)) return;
        const decision = decideComposerEnter(sendKeyMode, {
          key: event.key,
          shiftKey: event.shiftKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
          isComposing: event.nativeEvent.isComposing || event.keyCode === 229,
        });
        if (decision === 'newline') event.stopPropagation();
      }}
      onPaste={(event) => {
        const files = [...event.clipboardData.files];
        if (files.length > 0 && attachments) {
          event.preventDefault();
          attachments.addFiles(files);
        }
      }}
    >
      <div data-agent-column className="mx-auto w-full">
        <ContextChips />
        {mentionFiles.length > 0 ? (
          <div className="mb-1.5 flex flex-col rounded-md border border-border bg-popover p-1 text-xs shadow">
            {mentionFiles.map((file) => (
              <Button
                variant="ghost"
                size="default"
                key={file}
                type="button"
                className="rounded px-2 py-1 text-start hover:bg-muted"
                onClick={() => pickMention(file)}
              >
                @{file}
              </Button>
            ))}
          </div>
        ) : null}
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
          attachIcon={composerLayout === 'inline' ? <Plus className="size-5" /> : undefined}
          attachments={
            attachments ? (
              <AttachmentChips
                attachments={attachments.attachments}
                onRemove={attachments.remove}
              />
            ) : undefined
          }
          toolbar={
            <span className="flex min-w-0 items-center gap-1.5">
              {toolbar}
              <VoiceDictation
                value={value}
                onValueChange={onValueChange}
                {...(disabled ? { disabled } : {})}
              />
            </span>
          }
          allowEmpty={
            (attachments?.attachments.length ?? 0) > 0 ||
            getAgentHost().contextBus.getState().chips.length > 0
          }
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
  const alignment = useSetting<string>('agent.messageAlignment');

  useEffect(() => {
    void [stickKey]; // trigger only: stickKey is the growth signal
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
      <div
        data-agent-column
        data-agent-messages
        data-agent-alignment={
          alignment === 'full-width' || alignment === 'bubbles' ? alignment : 'bubble'
        }
        className="mx-auto flex w-full flex-col gap-5 px-4 py-4"
      >
        {children}
      </div>
    </div>
  );
}
