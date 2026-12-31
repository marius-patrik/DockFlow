import { resolveServerConfig, type ServerConfig } from './resolve-server-config';

let serverConfigInstance: ServerConfig | undefined;

/**
 * Lazy server-config singleton. Resolving config validates env and
 * throws on invalid/unsafe values (e.g. production or a non-loopback
 * bind without BETTER_AUTH_SECRET), so it must not run at import time:
 * CI smokes import auth/the tRPC router with no DATABASE_URL/.env just
 * to enumerate procedures (#351). The API server calls this (and
 * getAuth()) at startup, so a real deployment still fails fast.
 */
export function getServerConfig(): ServerConfig {
  serverConfigInstance ??= resolveServerConfig(process.env);
  return serverConfigInstance;
}
