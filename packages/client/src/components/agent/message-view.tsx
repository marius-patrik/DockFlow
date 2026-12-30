import 'react-diff-view/style/index.css';
import { memo, useState } from 'react';
import {
  Check,
  Copy,
  CornerDownLeft,
  GitBranch,
  RotateCcw,
  SquarePen,
} from '@/components/AnimatedIcon';
import { StreamingText } from '@/components/hairline/streaming-answer';
import { ToolCall } from '@/components/hairline/tool-call';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { writeClipboardText } from '@/lib/clipboard';
import { ctxAttrs } from '@/lib/ctx-attrs';
import { formatUsageLabel } from '@/lib/panel-ux/format-usage-label';
import { useContextActions } from '@/lib/use-context-actions';
import type { StoredMessage } from './api';
import { JsonDetails } from './json-details';
import { Markdown } from './markdown';
import { AcpPlanPart } from './message-view-acp-plan-part';
import { AcpToolPart } from './message-view-acp-tool-part';
import { asRecord } from './message-view-as-record';
import { asString } from './message-view-as-string';
import { FilePart } from './message-view-file-part';
import { ReasoningPart } from './message-view-reasoning-part';
import { toolPartStatus } from './message-view-tool-part-status';
import { partsArray } from './parts-array';
import { textOfParts } from './text-of-parts';

function MessageViewInner({
  message,
  authorLabel,
  streaming = false,
  onEdit,
  onRegenerate,
  onQuote,
  onBranch,
}: MessageViewProps) {
  const [copied, setCopied] = useState(false);
  const parts = partsArray(message.parts);
  const isUser = message.role === 'user';
  const copyText = textOfParts(message.parts);
  const usagePart = parts.find((part) => part.type === 'data-usage');
  const usage = formatUsageLabel(message.metadata ?? usagePart?.data, i18n.language);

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
        ? [{ id: 'agent.message.branch', label: i18n.t('branchFromHere'), onSelect: onBranch }]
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
            {i18n.t('panelUx.permissionAuditTitle')}: {asString(decision.title) ?? ''}
          </span>
          <span className="text-muted-foreground">
            {decision.cancelled === true
              ? i18n.t('panelUx.permissionCancel')
              : (asString(decision.choice) ?? '')}
            {' · '}
            {i18n.t(`panelUx.${scopeKey}`)}
            {decidedAt
              ? ` · ${new Intl.DateTimeFormat(i18n.language, {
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
                aria-label={i18n.t('branchFromHere')}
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
              aria-label={i18n.t('branchFromHere')}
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

export interface MessageViewProps {
  message: StoredMessage;
  authorLabel?: string | undefined;
  streaming?: boolean | undefined;
  onEdit?: (() => void) | undefined;
  onRegenerate?: (() => void) | undefined;
  onQuote?: ((text: string) => void) | undefined;
  onBranch?: (() => void) | undefined;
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
