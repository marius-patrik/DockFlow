import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isNativeClientOrigin } from '@dockflow/lib/remote-servers/native-client-origin';
import type {
  RemoteServerAuthMethod,
  RemoteServerEntry,
  RemoteServerSshTarget,
  RemoteServerTransport,
} from '@dockflow/lib/remote-servers/remote-server-types';

const MAX_TEXT = 200;
// Leading dash rejected: an ssh destination must never parse as an option.
const SAFE_TARGET = /^[A-Za-z0-9._@:][A-Za-z0-9._@:-]*$/;

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, MAX_TEXT);
  return trimmed ? trimmed : null;
}

function port(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535 ? parsed : fallback;
}

function origin(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch (error) {
    ignoreCaughtError(
      'normalize remote server origin',
      error,
      'a malformed stored origin drops the entry',
    );
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  // The native shell's own asset origin is never a server; dropping
  // it here also cleans registries poisoned by the old seeding.
  if (isNativeClientOrigin(raw)) return null;
  // Credentials never ride in a stored origin.
  if (url.username || url.password) return null;
  return url.origin;
}

function sshTarget(value: unknown): RemoteServerSshTarget | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const hostname = text(record.hostname);
  const alias = text(record.alias);
  if (!hostname && !alias) return null;
  if (hostname && !SAFE_TARGET.test(hostname)) return null;
  if (alias && !SAFE_TARGET.test(alias)) return null;
  const username = text(record.username);
  if (username && !SAFE_TARGET.test(username)) return null;
  const proxyJump = text(record.proxyJump);
  if (proxyJump && !SAFE_TARGET.test(proxyJump)) return null;
  return {
    hostname: hostname ?? (alias as string),
    username,
    port: port(record.port, 22),
    identityFile: text(record.identityFile),
    proxyJump,
    alias,
  };
}

/**
 * Junk-tolerant boundary parse for one persisted/imported server
 * entry. Unknown keys drop; anything unusable returns null instead
 * of throwing, so one bad entry never breaks the whole registry.
 */
export function normalizeRemoteServerEntry(value: unknown): RemoteServerEntry | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const id = text(record.id);
  const name = text(record.name);
  const serverOrigin = origin(record.origin);
  if (!id || !name || !serverOrigin) return null;
  const authMethod: RemoteServerAuthMethod =
    record.authMethod === 'system-login' ? 'system-login' : 'ssh-key';
  const transport: RemoteServerTransport =
    record.transport === 'ssh-forward' || record.transport === 'tailscale'
      ? record.transport
      : 'direct';
  return {
    id,
    name,
    origin: serverOrigin,
    authMethod,
    transport,
    ssh: sshTarget(record.ssh),
    color: text(record.color),
    icon: text(record.icon),
  };
}
