import { formatCount } from '@dockflow/lib/number-format/format-count';

/**
 * Model + token + cost visibility for one Agent answer (UX §20
 * Agent panel): the server attaches `{ model, usage, cost? }` as
 * message metadata on stream finish and the client persists it as a
 * `data-usage` part, so the label survives reload. Cost appears only
 * when the gateway/provider actually reported one — never estimated.
 * Junk-tolerant: every other shape reads as no label.
 */
export function formatUsageLabel(metadata: unknown, locale: string): string | null {
  const record =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>)
      : {};
  const usage =
    record.usage && typeof record.usage === 'object' && !Array.isArray(record.usage)
      ? (record.usage as Record<string, unknown>)
      : record;
  const pick = (source: Record<string, unknown>, ...keys: string[]): number | undefined => {
    for (const key of keys) {
      const value = source[key];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
    }
    return undefined;
  };
  const input = pick(usage, 'inputTokens', 'promptTokens', 'input_tokens', 'prompt_tokens');
  const output = pick(
    usage,
    'outputTokens',
    'completionTokens',
    'output_tokens',
    'completion_tokens',
  );
  const total =
    pick(usage, 'totalTokens', 'total_tokens') ??
    (input !== undefined && output !== undefined ? input + output : undefined);
  const cost = pick(record, 'cost', 'costUsd', 'cost_usd') ?? pick(usage, 'cost', 'costUsd');
  const currency =
    typeof record.currency === 'string' && /^[A-Z]{3}$/.test(record.currency)
      ? record.currency
      : 'USD';
  const model =
    typeof record.model === 'string' && record.model.trim() ? record.model.trim() : null;
  if (input === undefined && output === undefined && total === undefined && cost === undefined) {
    return null;
  }
  const parts: string[] = [];
  if (model) parts.push(model);
  if (input !== undefined) parts.push(`${formatCount(input, locale)} in`);
  if (output !== undefined) parts.push(`${formatCount(output, locale)} out`);
  if (total !== undefined && (input === undefined || output === undefined)) {
    parts.push(`${formatCount(total, locale)} tokens`);
  }
  if (cost !== undefined) {
    parts.push(
      new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
      }).format(cost),
    );
  }
  return parts.join(' · ');
}
