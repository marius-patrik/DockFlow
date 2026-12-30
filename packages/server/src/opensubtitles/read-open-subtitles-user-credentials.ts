import { readFile, rm } from 'node:fs/promises';
import { decodeOpenSubtitlesCredential } from '@dockflow/client/lib/service-keys/decode-opensubtitles-credential';
import { resolveOpenSubtitlesConfig } from '@dockflow/client/lib/service-keys/resolve-opensubtitles-config';
import {
  mergeProviderCredentials,
  type ProviderCredentials,
} from '@dockflow/client/lib/video-subtitles';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { getServiceKey } from '../keychain/get-service-key';
import { legacyOpenSubtitlesFile } from './legacy-open-subtitles-file';
import { storeOpenSubtitlesCredentials } from './store-opensubtitles-credentials';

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
