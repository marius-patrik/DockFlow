import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import {
  mergeProviderCredentials,
  type ProviderCredentials,
} from '@dockflow/client/lib/video-subtitles';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { decodeOpenSubtitlesCredential } from '@dockflow/plugin-keychain/functions/service-keys/decode-opensubtitles-credential';
import { resolveOpenSubtitlesConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-opensubtitles-config';
import { getServiceKey } from '../keychain/get-service-key';
import { storeOpenSubtitlesCredentials } from './store-opensubtitles-credentials';

/**
 * The account's own OpenSubtitles credentials from its Keychain
 * service key (decrypted server-side only). A legacy plaintext file
 * from the pre-Keychain Video setting migrates into the encrypted
 * row on first read and is deleted; when the database is unavailable
 * the legacy values still resolve so subtitles keep working and the
 * migration retries on the next read.
 */
export function legacyOpenSubtitlesFile(userId: string): string {
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(process.cwd(), 'data', 'video-subtitle-provider', `${safe}.json`);
}

async function readLegacyCredentials(userId: string): Promise<ProviderCredentials> {
  try {
    const parsed = JSON.parse(await readFile(legacyOpenSubtitlesFile(userId), 'utf8')) as Partial<
      Record<keyof ProviderCredentials, unknown>
    >;
    return mergeProviderCredentials(null, {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : undefined,
      username: typeof parsed.username === 'string' ? parsed.username : undefined,
      password: typeof parsed.password === 'string' ? parsed.password : undefined,
    });
  } catch (error) {
    ignoreCaughtError(
      'read legacy credentials in read opensubtitles credentials',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return { apiKey: null, username: null, password: null };
  }
}

export async function readOpenSubtitlesUserCredentials(
  userId: string,
): Promise<ProviderCredentials> {
  const stored = await getServiceKey(userId, 'opensubtitles');
  if (stored) {
    // The encrypted row wins; any stale plaintext copy goes away.
    await rm(legacyOpenSubtitlesFile(userId), { force: true }).catch(() => undefined);
    const credential = decodeOpenSubtitlesCredential(stored.value);
    let username = '';
    try {
      username = resolveOpenSubtitlesConfig(stored.config).username;
    } catch (error) {
      ignoreCaughtError(
        'read open subtitles user credentials in read opensubtitles credentials',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
      username = '';
    }
    return {
      apiKey: credential.apiKey ?? null,
      username: username || null,
      password: credential.password ?? null,
    };
  }
  const legacy = await readLegacyCredentials(userId);
  if (legacy.apiKey || legacy.username || legacy.password) {
    try {
      await storeOpenSubtitlesCredentials(userId, legacy);
      await rm(legacyOpenSubtitlesFile(userId), { force: true });
    } catch {
      // Database unavailable: keep resolving from the legacy file and
      // retry the migration next read. Never log the values.
    }
  }
  return legacy;
}
