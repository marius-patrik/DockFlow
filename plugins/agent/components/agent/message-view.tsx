import {
  Brain,
  Check,
  ChevronRight,
  Copy,
  CornerDownLeft,
  GitBranch,
  RotateCcw,
  SquarePen,
} from '@dockflow/lib/components/AnimatedIcon';
import { Circle, File as FileIcon, ListTodo, LoaderCircle } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { Diff, Hunk, parseDiff } from 'react-diff-view';
import type { AgentToolCallStatus } from '../agent-host/agent-host-types';
import { getAgentHost } from '../agent-host/get-agent-host';
import 'react-diff-view/style/index.css';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { writeClipboardText } from '@dockflow/lib/clipboard';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { ctxAttrs, useContextActions } from '@dockflow/lib/context-target';
import { formatUsageLabel } from '@dockflow/lib/panel-ux/format-usage-label';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { partsArray, type StoredMessage, textOfParts } from './api';
import { Markdown } from './markdown';

/**
 * Renders one stored/live message: UIMessage parts (text, reasoning, tool
 * calls, files, sources) plus the ACP transcript parts this panel persists
 * (acp-tool / acp-plan / acp-unknown). Unknown parts render as JSON details
 * rather than being dropped.
 */

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

export function JsonDetails({ label, value }: { label: string; value: unknown }) {
  return (
    <details className="group rounded-md border border-border/70 bg-muted/30 px-2.5 py-1.5 text-xs">
      <summary className="flex cursor-pointer items-center gap-1 font-medium text-muted-foreground select-none">
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90 rtl:-scale-x-100" />
        {label}
      </summary>
      <pre className="mt-1.5 max-h-72 overflow-auto font-mono text-caption leading-prose whitespace-pre-wrap break-words">
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  );
}

// --- diff (ACP tool content {type:'diff', path, oldText, newText}) -----------

/** Synthesise a single-hunk unified diff from old/new text (LCS lines). */
function unifiedDiff(path: string, oldText: string, newText: string): string {
  const oldLines = oldText ? oldText.replace(/\n$/, '').split('\n') : [];
  const newLines = newText ? newText.replace(/\n$/, '').split('\n') : [];
  const body: string[] = [];
  if (oldLines.length * newLines.length > 400_000) {
    for (const line of oldLines) body.push(`-${line}`);
    for (const line of newLines) body.push(`+${line}`);
  } else {
    const dp: number[][] = Array.from({ length: oldLines.length + 1 }, () =>
      new Array<number>(newLines.length + 1).fill(0),
    );
    const at = (i: number, j: number): number => dp[i]?.[j] ?? 0;
    for (let i = oldLines.length - 1; i >= 0; i--) {
      const row = dp[i];
      if (!row) continue;
      for (let j = newLines.length - 1; j >= 0; j--) {
        row[j] =
          oldLines[i] === newLines[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
      }
    }
    let i = 0;
    let j = 0;
    while (i < oldLines.length && j < newLines.length) {
      if (oldLines[i] === newLines[j]) {
        body.push(` ${oldLines[i]}`);
        i++;
        j++;
      } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
        body.push(`-${oldLines[i]}`);
        i++;
      } else {
        body.push(`+${newLines[j]}`);
        j++;
      }
    }
    while (i < oldLines.length) body.push(`-${oldLines[i++]}`);
    while (j < newLines.length) body.push(`+${newLines[j++]}`);
  }
  return [
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -1,${oldLines.length} +1,${newLines.length} @@`,
    ...body,
    '',
  ].join('\n');
}

export function DiffContent({
  path,
  oldText,
  newText,
}: {
  path: string;
  oldText: string;
  newText: string;
}) {
  const parsed = useMemo(() => {
    try {
      const [file] = parseDiff(unifiedDiff(path, oldText, newText));
      return file && file.hunks.length > 0 ? file : null;
    } catch (error) {
      ignoreCaughtError(
        'parse message diff',
        error,
        'an unparseable diff falls back to the plain text view',
      );
      return null;
    }
  }, [path, oldText, newText]);
  if (!parsed) {
    return (
      <div className="flex flex-col gap-1 text-xs">
        <span className="font-mono text-muted-foreground">{path}</span>
        <pre className="max-h-72 overflow-auto rounded-md bg-muted/40 p-2 font-mono whitespace-pre-wrap">
          {newText}
        </pre>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-md border border-border/70 text-xs">
      <div className="border-b border-border/70 bg-muted/40 px-2.5 py-1 font-mono text-caption text-muted-foreground">
        {path}
      </div>
      <Diff viewType="unified" diffType={parsed.type} hunks={parsed.hunks}>
        {(hunks) => hunks.map((hunk) => <Hunk key={hunk.content} hunk={hunk} />)}
      </Diff>
    </div>
  );
}

// --- ACP tool content blocks ---------------------------------------------------

function AcpContentBlock({ block }: { block: Record<string, unknown> }) {
  if (block.type === 'diff') {
    return (
      <DiffContent
        path={asString(block.path) ?? 'file'}
        oldText={typeof block.oldText === 'string' ? block.oldText : ''}
        newText={typeof block.newText === 'string' ? block.newText : ''}
      />
    );
  }
  if (block.type === 'content') {
    const content = asRecord(block.content);
    if (content.type === 'text' && typeof content.text === 'string') {
      return <Markdown text={content.text} />;
    }
    return <JsonDetails label="Content" value={content} />;
  }
  if (block.type === 'terminal') {
    return (
      <p className="text-xs text-muted-foreground">
        Terminal {asString(block.terminalId) ?? ''} (output shown by the agent)
      </p>
    );
  }
  return <JsonDetails label={`Content (${String(block.type ?? 'unknown')})`} value={block} />;
}

function acpToolStatus(status: unknown): AgentToolCallStatus {
  switch (status) {
    case 'completed':
      return 'done';
    case 'failed':
      return 'error';
    case 'in_progress':
      return 'running';
    default:
      return 'preparing';
  }
}

function AcpToolPart({ tool }: { tool: Record<string, unknown> }) {
  const ToolCall = getAgentHost().hairline.toolCall;
  const content = Array.isArray(tool.content) ? tool.content.map(asRecord) : [];
  const locations = Array.isArray(tool.locations) ? tool.locations.map(asRecord) : [];
  const status = acpToolStatus(tool.status);
  return (
    <ToolCall
      name={asString(tool.kind) ?? 'tool'}
      title={asString(tool.title) ?? asString(tool.kind) ?? 'Tool call'}
      status={status}
      input={tool.rawInput}
      errorText={status === 'error' ? asString(tool.error) : undefined}
      defaultOpen={content.length > 0}
      renderOutput={
        content.length > 0 || locations.length > 0
          ? () => (
              <div className="flex flex-col gap-2">
                {withContentKeys(
                  locations,
                  (location) => `${asString(location.path) ?? ''}:${String(location.line ?? '')}`,
                ).map(({ key, item: location }) => (
                  <span key={key} className="font-mono text-caption text-muted-foreground">
                    {asString(location.path) ?? ''}
                    {typeof location.line === 'number' ? `:${location.line}` : ''}
                  </span>
                ))}
                {withContentKeys(content, (block) => JSON.stringify(block)).map(
                  ({ key, item: block }) => (
                    <AcpContentBlock key={key} block={block} />
                  ),
                )}
              </div>
            )
          : undefined
      }
      output={content.length > 0 ? content : tool.rawOutput}
    />
  );
}

function AcpPlanPart({ entries }: { entries: unknown }) {
  const list = Array.isArray(entries) ? entries.map(asRecord) : [];
  if (list.length === 0) return null;
  return (
    <div className="rounded-md border border-border/70 bg-muted/30 px-3 py-2">
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <ListTodo className="size-3.5" /> Plan
      </p>
      <ul className="flex flex-col gap-1 text-sm">
        {withContentKeys(list, (entry) => asString(entry.content) ?? '').map(
          ({ key, item: entry }) => (
            <li key={key} className="flex items-start gap-2">
              {entry.status === 'completed' ? (
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
              ) : entry.status === 'in_progress' ? (
                <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" />
              ) : (
                <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground/60" />
              )}
              <span
                className={entry.status === 'completed' ? 'text-muted-foreground line-through' : ''}
              >
                {asString(entry.content) ?? ''}
                {asString(entry.priority) && entry.priority !== 'medium' ? (
                  <span className="ms-1.5 text-xs text-muted-foreground">
                    ({String(entry.priority)})
                  </span>
                ) : null}
              </span>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

// --- generic parts -------------------------------------------------------------

function toolPartStatus(state: unknown): AgentToolCallStatus {
  switch (state) {
    case 'input-streaming':
      return 'preparing';
    case 'output-available':
      return 'done';
    case 'output-error':
      return 'error';
    case 'output-denied':
      return 'denied';
    default:
      return 'running';
  }
}

function FilePart({ part }: { part: Record<string, unknown> }) {
  const mediaType = asString(part.mediaType) ?? '';
  const url = asString(part.url);
  const filename = asString(part.filename) ?? 'attachment';
  if (mediaType.startsWith('image/') && url) {
    return (
      <img
        src={url}
        alt={filename}
        className="aspect-[4/3] max-h-80 w-full max-w-xl rounded-md border border-border object-contain"
      />
    );
  }
  const chip = (
    <>
      <FileIcon className="size-3.5 shrink-0" />
      <span className="max-w-56 truncate">{filename}</span>
      {part.truncated ? <span className="text-muted-foreground">(stored on server)</span> : null}
    </>
  );
  const className =
    'inline-flex w-fit items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2 py-1 text-xs';
  return url ? (
    <a href={url} download={filename} className={`${className} hover:bg-muted`}>
      {chip}
    </a>
  ) : (
    <span className={className}>{chip}</span>
  );
}

function ReasoningPart({ text, streaming }: { text: string; streaming?: boolean | undefined }) {
  if (!text.trim()) return null;
  return (
    <details className="group" open={streaming || undefined}>
      <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground select-none">
        <Brain className="size-3.5" />
        {streaming ? 'Thinking…' : 'Thought'}
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90 rtl:-scale-x-100" />
      </summary>
      <div className="mt-1.5 border-s-2 border-border ps-3 text-muted-foreground italic [&_*]:text-sm">
        <Markdown text={text} streaming={streaming} />
      </div>
    </details>
  );
}

export interface MessageViewProps {
  message: StoredMessage;
  authorLabel?: string | undefined;
  streaming?: boolean | undefined;
  onEdit?: (() => void) | undefined;
  onRegenerate?: (() => void) | undefined;
  onQuote?: ((text: string) => void) | undefined;
  onBranch?: (() => void) | undefined;
}

function MessageViewInner({
  message,
  authorLabel,
  streaming = false,
  onEdit,
  onRegenerate,
  onQuote,
  onBranch,
}: MessageViewProps) {
  const StreamingText = getAgentHost().hairline.streamingText;
  const ToolCall = getAgentHost().hairline.toolCall;
  const [copied, setCopied] = useState(false);
  const parts = partsArray(message.parts);
  const isUser = message.role === 'user';
  const copyText = textOfParts(message.parts);
  const usagePart = parts.find((part) => part.type === 'data-usage');
  const usage = formatUsageLabel(message.metadata ?? usagePart?.data, getAgentHost().language());

  const copy = async () => {
    try {
      const ok = await writeClipboardText(copyText, { source: 'Agent message', quiet: true });
      if (!ok) throw new Error('copy failed');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.add({ title: 'Copy failed' });
    }
  };

  useContextActions(['agent-message'], (target) => {
    if (target.payload.id !== message.id) return null;
    return [
      { id: 'agent.message.copy', label: 'Copy message', onSelect: () => void copy() },
      ...(onQuote && copyText
        ? [
            {
              id: 'agent.message.quote',
              label: 'Quote in reply',
              onSelect: () => onQuote(copyText),
            },
          ]
        : []),
      ...(onBranch
        ? [
            {
              id: 'agent.message.branch',
              label: getAgentHost().translate('branchFromHere'),
              onSelect: onBranch,
            },
          ]
        : []),
      ...(onEdit ? [{ id: 'agent.message.edit', label: 'Edit message', onSelect: onEdit }] : []),
      ...(onRegenerate
        ? [
            {
              id: 'agent.message.regenerate',
              label: 'Regenerate',
              onSelect: onRegenerate,
            },
          ]
        : []),
    ];
  });

  // Group consecutive text parts so markdown renders as one document.
  const rendered: React.ReactNode[] = [];
  let textBuffer: string[] = [];
  const flushText = (key: string) => {
    if (textBuffer.length === 0) return;
    const text = textBuffer.join('\n\n');
    textBuffer = [];
    if (!text.trim()) return;
    rendered.push(
      isUser ? (
        <p key={key} className="break-words whitespace-pre-wrap">
          {text}
        </p>
      ) : streaming ? (
        <StreamingText key={key} status="streaming">
          <Markdown text={text} streaming />
        </StreamingText>
      ) : (
        <Markdown key={key} text={text} />
      ),
    );
  };

  parts.forEach((part, index) => {
    const key = `part-${index}`;
    const type = typeof part.type === 'string' ? part.type : '';
    if (type === 'text') {
      if (typeof part.text === 'string') textBuffer.push(part.text);
      return;
    }
    flushText(`${key}-text`);
    if (type === 'reasoning') {
      rendered.push(
        <ReasoningPart
          key={key}
          text={typeof part.text === 'string' ? part.text : ''}
          streaming={streaming && part.state === 'streaming'}
        />,
      );
    } else if (type === 'data-context') {
      const data = asRecord(part.data);
      const items = Array.isArray(data?.items) ? data.items : [];
      rendered.push(
        <div key={key} className="flex flex-wrap gap-1.5">
          {items.map((item) => {
            const record = asRecord(item);
            return (
              <span
                key={JSON.stringify(item)}
                className="rounded-md border border-border bg-muted/40 px-2 py-1 text-xs"
              >
                {asString(record?.label) ?? 'context'}{' '}
                <span className="text-muted-foreground">[{asString(record?.kind) ?? ''}]</span>
              </span>
            );
          })}
        </div>,
      );
    } else if (type === 'file') {
      rendered.push(<FilePart key={key} part={part} />);
    } else if (type === 'dynamic-tool' || type.startsWith('tool-')) {
      const name = asString(part.toolName) ?? (type.startsWith('tool-') ? type.slice(5) : 'tool');
      rendered.push(
        <ToolCall
          key={key}
          name={name}
          title={asString(part.title) ?? name}
          status={toolPartStatus(part.state)}
          input={part.input}
          output={part.output}
          errorText={asString(part.errorText)}
        />,
      );
    } else if (type === 'acp-tool') {
      rendered.push(<AcpToolPart key={key} tool={asRecord(part.tool)} />);
    } else if (type === 'acp-plan') {
      rendered.push(<AcpPlanPart key={key} entries={part.entries} />);
    } else if (type === 'acp-unknown') {
      rendered.push(
        <JsonDetails key={key} label={asString(part.label) ?? 'Agent update'} value={part.raw} />,
      );
    } else if (type === 'source-url') {
      const url = asString(part.url);
      rendered.push(
        url ? (
          <a
            key={key}
            href={url}
            target="_blank"
            rel="noreferrer noopener"
            className="w-fit rounded-md border border-border bg-muted/40 px-2 py-1 text-xs hover:bg-muted"
          >
            {asString(part.title) ?? url}
          </a>
        ) : null,
      );
    } else if (type === 'data-usage') {
      // Model/token/cost label renders under the message, not inline.
    } else if (type === 'acp-permission') {
      const decision = asRecord(part.decision);
      const decidedAt = asString(decision.decidedAt);
      const scopeKey =
        decision.scope === 'allow-always'
          ? 'permissionScopeAllowAlways'
          : decision.scope === 'reject-once'
            ? 'permissionScopeRejectOnce'
            : decision.scope === 'reject-always'
              ? 'permissionScopeRejectAlways'
              : decision.scope === 'allow-once'
                ? 'permissionScopeAllowOnce'
                : 'permissionScopeUnknown';
      rendered.push(
        <div
          key={key}
          data-agent-permission-audit
          className="flex flex-col gap-0.5 rounded-md border border-border/70 bg-muted/30 px-2.5 py-1.5 text-xs"
        >
          <span className="font-medium">
            {getAgentHost().translate('panelUx.permissionAuditTitle')}:{' '}
            {asString(decision.title) ?? ''}
          </span>
          <span className="text-muted-foreground">
            {decision.cancelled === true
              ? getAgentHost().translate('panelUx.permissionCancel')
              : (asString(decision.choice) ?? '')}
            {' · '}
            {getAgentHost().translate(`panelUx.${scopeKey}`)}
            {decidedAt
              ? ` · ${new Intl.DateTimeFormat(getAgentHost().language(), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(decidedAt))}`
              : ''}
          </span>
          {asString(decision.rawInput) ? (
            <pre className="max-h-32 overflow-auto font-mono text-caption whitespace-pre-wrap">
              {asString(decision.rawInput)}
            </pre>
          ) : null}
        </div>,
      );
    } else if (type === 'step-start') {
      // Stream bookkeeping, nothing to show.
    } else if (type) {
      rendered.push(<JsonDetails key={key} label={type} value={part} />);
    }
  });
  flushText('part-end');

  const actions = !streaming && (copyText || onEdit || onRegenerate || onBranch);

  if (isUser) {
    return (
      <div
        data-agent-message
        data-agent-role="user"
        className="group/message flex flex-col items-end gap-1"
        {...ctxAttrs('agent-message', { id: String(message.id), label: 'Message' })}
      >
        <div data-agent-user-bubble className="text-foreground">
          <div className="flex flex-col gap-2">{rendered}</div>
        </div>
        {actions ? (
          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover/message:opacity-100">
            {copyText ? (
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6"
                onClick={() => void copy()}
                aria-label="Copy message"
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              </Button>
            ) : null}
            {onQuote && copyText ? (
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6"
                onClick={() => onQuote(copyText)}
                aria-label="Quote in reply"
              >
                <CornerDownLeft className="size-3.5" />
              </Button>
            ) : null}
            {onBranch ? (
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6"
                onClick={onBranch}
                aria-label={getAgentHost().translate('branchFromHere')}
              >
                <GitBranch className="size-3.5" />
              </Button>
            ) : null}
            {onEdit ? (
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6"
                onClick={onEdit}
                aria-label="Edit message"
              >
                <SquarePen className="size-3.5" />
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      data-agent-message
      data-agent-role="assistant"
      className="group/message flex min-w-0 flex-col gap-2"
      {...ctxAttrs('agent-message', { id: String(message.id), label: authorLabel ?? 'Message' })}
    >
      {authorLabel ? (
        <p className="text-xs font-medium text-muted-foreground">{authorLabel}</p>
      ) : null}
      <div data-agent-assistant-bubble className="flex min-w-0 flex-col gap-2">
        {rendered}
      </div>
      {usage || actions ? (
        <div className="flex items-center gap-1">
          {copyText && !streaming ? (
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-6 opacity-0 transition-opacity group-hover/message:opacity-100"
              onClick={() => void copy()}
              aria-label="Copy answer"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            </Button>
          ) : null}
          {onQuote && copyText && !streaming ? (
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-6 opacity-0 transition-opacity group-hover/message:opacity-100"
              onClick={() => onQuote(copyText)}
              aria-label="Quote in reply"
            >
              <CornerDownLeft className="size-3.5" />
            </Button>
          ) : null}
          {onBranch && !streaming ? (
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-6 opacity-0 transition-opacity group-hover/message:opacity-100"
              onClick={onBranch}
              aria-label={getAgentHost().translate('branchFromHere')}
            >
              <GitBranch className="size-3.5" />
            </Button>
          ) : null}
          {onRegenerate && !streaming ? (
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-6 opacity-0 transition-opacity group-hover/message:opacity-100"
              onClick={onRegenerate}
              aria-label="Regenerate answer"
            >
              <RotateCcw className="size-3.5" />
            </Button>
          ) : null}
          {usage ? <span className="text-caption text-muted-foreground">{usage}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Three-dot typing indicator (Assistant waiting/working, submitted agent). */
export function TypingIndicator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className="size-1.5 animate-pulse rounded-full bg-muted-foreground/70"
            style={{ animationDelay: `${index * 200}ms` }}
          />
        ))}
      </span>
      {label}
    </div>
  );
}

/**
 * Memoized: streaming updates re-render only the streaming message, not the
 * whole history. Callers pass a fresh message object each render, so compare
 * by content fields; callbacks compare by presence (they close over the
 * message, which is content-compared).
 */
export const MessageView = memo(
  MessageViewInner,
  (prev, next) =>
    prev.message.id === next.message.id &&
    prev.message.role === next.message.role &&
    prev.message.parts === next.message.parts &&
    prev.message.metadata === next.message.metadata &&
    prev.authorLabel === next.authorLabel &&
    prev.streaming === next.streaming &&
    Boolean(prev.onEdit) === Boolean(next.onEdit) &&
    Boolean(prev.onRegenerate) === Boolean(next.onRegenerate) &&
    Boolean(prev.onQuote) === Boolean(next.onQuote) &&
    Boolean(prev.onBranch) === Boolean(next.onBranch),
);
