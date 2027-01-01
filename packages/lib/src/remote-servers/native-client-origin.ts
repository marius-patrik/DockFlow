/**
 * Native (Tauri) client origins: the one canonical list every side
 * derives from — client seeding/picker/restore, server CORS/auth
 * trust, passkey exclusion, and cookie policy.
 *
 * The bundled native UI is served by Tauri's asset protocol, never
 * by a Dockflow server: Windows WebView2 loads it from
 * `http://tauri.localhost`, macOS/Linux from `tauri://localhost`
 * (some configurations use `https://tauri.localhost`). That origin
 * is the client's own shell, so it must never be seeded, stored, or
 * selected as a server entry — doing so suppresses the first-run
 * server picker and points every API call at the asset protocol
 * (the native first-run black screen, #1899). Conversely, a
 * Dockflow server must trust these exact origins by default, or
 * the native client can never pair with it credentialed.
 */
import { ignoreCaughtError } from '../caught-error/ignore-caught-error';

export const NATIVE_CLIENT_ORIGINS = [
  'http://tauri.localhost',
  'https://tauri.localhost',
  'tauri://localhost',
] as const;

/**
 * The integrated local server native first run pairs with: the
 * server bundle's default loopback bind. It is ordinary registry
 * data the user can edit or replace with any remote server.
 */
export const DEFAULT_LOCAL_SERVER_ORIGIN = 'http://127.0.0.1:3001';

/** True when `origin` is the native shell's own asset origin. */
export function isNativeClientOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  let url: URL;
  try {
    url = new URL(origin);
  } catch (error) {
    ignoreCaughtError(
      'parse native client origin',
      error,
      'a malformed origin is not the native shell origin',
    );
    return false;
  }
  if (url.protocol === 'tauri:') return true;
  return (
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    url.hostname.toLowerCase() === 'tauri.localhost'
  );
}
