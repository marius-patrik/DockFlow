import { REMOTE_COMMANDS, type RemoteCommand, type RemoteCommandKind } from './video-extensions';

export function normalizeRemoteCommand(input: unknown): RemoteCommand | null {
  if (typeof input !== 'object' || input === null) return null;
  const raw = input as Record<string, unknown>;
  const kind = raw.kind as RemoteCommandKind;
  if (!REMOTE_COMMANDS.includes(kind)) return null;
  const numeric = typeof raw.value === 'number' && Number.isFinite(raw.value) ? raw.value : null;
  if (kind === 'seek-to') return numeric === null ? null : { kind, value: Math.max(0, numeric) };
  if (kind === 'volume')
    return numeric === null ? null : { kind, value: Math.min(1, Math.max(0, numeric)) };
  if (kind === 'rate')
    return numeric === null ? null : { kind, value: Math.min(4, Math.max(0.25, numeric)) };
  if (kind === 'seek-back' || kind === 'seek-forward')
    return { kind, value: numeric === null ? 10 : Math.min(600, Math.max(1, Math.abs(numeric))) };
  return { kind, value: null };
}
