import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { InlineAiAssistAction } from '@/lib/inline-ai-assist/inline-ai-assist-types';
import { wordDiff } from '@/lib/inline-ai-assist/word-diff';
import { useTRPC } from '@/lib/trpc';
import { useSetting } from '@/lib/use-setting';

const ACTIONS: Array<{ action: InlineAiAssistAction; labelKey: string }> = [
  { action: 'improve', labelKey: 'inlineAssistImprove' },
  { action: 'shorten', labelKey: 'inlineAssistShorten' },
  { action: 'expand', labelKey: 'inlineAssistExpand' },
];

/**
 * Inline AI assist for a long text field (UX §18): opt-in via
 * `agent.inlineAssist` (off by default, renders nothing while off).
 * Improve/Shorten/Expand ask the configured model through the
 * server; the suggestion renders as a word diff and only Accept
 * changes the field — Reject and every failure keep the text.
 */
export function InlineAiAssist({
  value,
  onAccept,
}: {
  value: string;
  onAccept: (next: string) => void;
}) {
  const { t } = useTranslation();
  const enabled = useSetting<boolean>('agent.inlineAssist') === true;
  const model = useSetting<string>('agent.defaultModel');
  const trpc = useTRPC();
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const assist = useMutation(
    trpc.agent.inlineAssist.mutationOptions({
      onSuccess: (data) => {
        setError(null);
        setSuggestion(data.suggestion);
      },
      onError: (mutationError) => {
        setSuggestion(null);
        const message = mutationError.message;
        setError(
          message.includes('no-model')
            ? t('inlineAssistNoModel')
            : message.includes('gateway-unreachable')
              ? t('inlineAssistGatewayDown')
              : t('inlineAssistFailed'),
        );
      },
    }),
  );
  if (!enabled) return null;
  const run = (action: InlineAiAssistAction) => {
    // Forms never silently disable submit for blank input: the
    // buttons stay enabled and a blank click explains itself.
    if (!value.trim()) {
      setSuggestion(null);
      setError(t('inlineAssistEmpty'));
      return;
    }
    setError(null);
    assist.mutate({
      action,
      text: value,
      ...(model?.trim() ? { model: model.trim() } : {}),
    });
  };
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-1">
        {ACTIONS.map(({ action, labelKey }) => (
          <Button
            key={action}
            type="button"
            size="sm"
            variant="ghost"
            disabled={assist.isPending}
            onClick={() => run(action)}
          >
            {t(labelKey)}
          </Button>
        ))}
        {assist.isPending ? (
          <span role="status" className="text-xs text-muted-foreground">
            {t('inlineAssistBusy')}
          </span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {suggestion !== null ? (
        <div className="grid gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2">
          <p className="text-xs font-medium">{t('inlineAssistSuggestion')}</p>
          <p className="whitespace-pre-wrap text-sm">
            {wordDiff(value, suggestion).map((segment, index, segments) => {
              const key = `${index}-${segments.slice(0, index).reduce((sum, run) => sum + run.text.length, 0)}`;
              return segment.kind === 'same' ? (
                <span key={key}>{segment.text}</span>
              ) : segment.kind === 'added' ? (
                <ins key={key} className="bg-success/20 no-underline">
                  {segment.text}
                </ins>
              ) : (
                <del key={key} className="bg-destructive/15">
                  {segment.text}
                </del>
              );
            })}
          </p>
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onAccept(suggestion);
                setSuggestion(null);
              }}
            >
              {t('inlineAssistAccept')}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setSuggestion(null)}>
              {t('inlineAssistReject')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
