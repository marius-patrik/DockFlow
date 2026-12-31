import { captureContext } from '@dockflow/lib/capture-context';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { makeContextItem, useContextBus } from '@dockflow/lib/context-bus';
import type { ContextTargetType } from '@dockflow/lib/context-target';
import { useOmnibarSubmitBridge } from '@dockflow/lib/omnibar';
import { decideComposerEnter } from '@dockflow/lib/send-key/decide-composer-enter';
import { resolveSendKeyMode } from '@dockflow/lib/send-key/resolve-send-key-mode';
import { useSetting } from '@dockflow/lib/settings';
import { getToolbarFocus } from '@dockflow/lib/toolbar-focus';
import { useTRPCClient } from '@dockflow/lib/trpc';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getAgentHost } from '../agent-host/get-agent-host';
import { AttachmentChips } from './attachment-chips';
import type { AgentComposerProps } from './composer';
import { ContextChips } from './context-chips';
import { VoiceDictation } from './voice-dictation';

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
  const client = useTRPCClient();
  const composerLayout = useSetting<string>('agent.composerLayout');
  const sendKeyMode = resolveSendKeyMode(useSetting<string>('agent.sendKey'));
  const addChips = useContextBus((state) => state.addChips);
  const pendingMessage = useContextBus((state) => state.pendingMessage);
  const setPendingMessage = useContextBus((state) => state.setPendingMessage);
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
      const items = await captureContext({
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
            (attachments?.attachments.length ?? 0) > 0 || useContextBus.getState().chips.length > 0
          }
          autoFocus={autoFocus}
        />
      </div>
    </div>
  );
}
