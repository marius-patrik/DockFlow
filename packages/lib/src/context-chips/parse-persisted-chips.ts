import type { ContextItem, ContextKind } from '@dockflow/lib/context-bus-core';
import { capContextItems } from '@dockflow/lib/context-bus-core';
import { isSensitiveContextItem } from '@dockflow/lib/is-sensitive-context-item';

/**
 * Junk-tolerant parse of persisted @-context chips (TODO row 63):
 * stored data is untrusted (older builds, hand edits, truncated
 * writes), so every field is re-validated, sensitive sources are
 * dropped again, duplicates collapse by id, stale captures expire
 * and the send caps re-apply. A chip that survives is exactly the
 * item the composer would have sent.
 */

export const PERSISTED_CHIP_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const KINDS: ReadonlySet<string> = new Set<ContextKind>([
  'selection',
  'file',
  'diff',
  'terminal',
  'db-result',
  'db-schema',
  'page',
  'issue',
  'pull-request',
  'image',
  'text',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRef(raw: unknown): ContextItem['ref'] {
  if (!isRecord(raw)) return undefined;
  const ref: NonNullable<ContextItem['ref']> = {};
  if (typeof raw.path === 'string') ref.path = raw.path;
  if (typeof raw.url === 'string') ref.url = raw.url;
  if (typeof raw.number === 'number' && Number.isFinite(raw.number)) ref.number = raw.number;
  if (typeof raw.commit === 'string') ref.commit = raw.commit;
  if (
    isRecord(raw.range) &&
    typeof raw.range.startLine === 'number' &&
    typeof raw.range.endLine === 'number'
  ) {
    ref.range = { startLine: raw.range.startLine, endLine: raw.range.endLine };
  }
  if (
    isRecord(raw.repo) &&
    typeof raw.repo.owner === 'string' &&
    typeof raw.repo.name === 'string'
  ) {
    ref.repo = { owner: raw.repo.owner, name: raw.repo.name };
  }
  return Object.keys(ref).length > 0 ? ref : undefined;
}

function parseChip(raw: unknown, now: number): ContextItem | null {
  if (!isRecord(raw)) return null;
  const { id, kind, label, source, body, capturedAt } = raw;
  if (typeof id !== 'string' || id === '') return null;
  if (typeof kind !== 'string' || !KINDS.has(kind)) return null;
  if (typeof label !== 'string' || label === '') return null;
  if (typeof body !== 'string') return null;
  if (!isRecord(source)) return null;
  if (typeof source.panelId !== 'string' || typeof source.targetType !== 'string') return null;
  if (typeof capturedAt !== 'string') return null;
  const capturedMs = Date.parse(capturedAt);
  if (!Number.isFinite(capturedMs)) return null;
  if (now - capturedMs > PERSISTED_CHIP_MAX_AGE_MS) return null;
  const item: ContextItem = {
    id,
    kind: kind as ContextKind,
    label,
    source: { panelId: source.panelId, targetType: source.targetType },
    body,
    capturedAt,
  };
  const ref = parseRef(raw.ref);
  if (ref) item.ref = ref;
  if (typeof raw.language === 'string') item.language = raw.language;
  if (
    isRecord(raw.truncated) &&
    typeof raw.truncated.originalBytes === 'number' &&
    typeof raw.truncated.keptBytes === 'number'
  ) {
    item.truncated = {
      originalBytes: raw.truncated.originalBytes,
      keptBytes: raw.truncated.keptBytes,
    };
  }
  return isSensitiveContextItem(item) ? null : item;
}

export function parsePersistedChips(raw: unknown, now: number = Date.now()): ContextItem[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, ContextItem>();
  for (const entry of raw) {
    const chip = parseChip(entry, now);
    if (chip) byId.set(chip.id, chip);
  }
  return capContextItems([...byId.values()]);
}
