import { serviceKeys } from '@dockflow/client/db/tables/service-keys';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { aiProviderConfigRecord } from '@dockflow/plugin-keychain/functions/service-keys/ai-provider-config-record';
import { decodeOpenSubtitlesCredential } from '@dockflow/plugin-keychain/functions/service-keys/decode-opensubtitles-credential';
import { decodeScrobbleCredential } from '@dockflow/plugin-keychain/functions/service-keys/decode-scrobble-credential';
import { encodeOpenSubtitlesCredential } from '@dockflow/plugin-keychain/functions/service-keys/encode-opensubtitles-credential';
import { encodeScrobbleCredential } from '@dockflow/plugin-keychain/functions/service-keys/encode-scrobble-credential';
import { normalizeServiceKeyValue } from '@dockflow/plugin-keychain/functions/service-keys/normalize-service-key-value';
import { openSubtitlesConfigRecord } from '@dockflow/plugin-keychain/functions/service-keys/opensubtitles-config-record';
import { resolveAiProviderConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-ai-provider-config';
import { resolveOpenSubtitlesConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-opensubtitles-config';
import { resolveScrobbleConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-scrobble-config';
import { scrobbleConfigRecord } from '@dockflow/plugin-keychain/functions/service-keys/scrobble-config-record';
import {
  isScrobbleService,
  SCROBBLE_SERVICE_INFO,
} from '@dockflow/plugin-keychain/functions/service-keys/scrobble-service';
import { serviceKeyHint } from '@dockflow/plugin-keychain/functions/service-keys/service-key-hint';
import {
  SERVICE_KEY_SERVICES,
  type ServiceKeyService,
} from '@dockflow/plugin-keychain/functions/service-keys/service-key-types';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { serviceKeys } from '../db/tables/service-keys';
import { decryptPassword, encryptPassword } from '../db-drivers';
import { removeLegacyOpenSubtitlesFile } from '../opensubtitles/remove-legacy-opensubtitles-file';
import { resolveOpenSubtitlesCredentials } from '../opensubtitles/resolve-opensubtitles-credentials';
import { testOpenSubtitlesConnection } from '../opensubtitles/test-opensubtitles-connection';
import { protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { audioscrobblerAuthFinish } from '../scrobble/audioscrobbler-auth-finish';
import { audioscrobblerAuthStart } from '../scrobble/audioscrobbler-auth-start';
import { getServiceKey } from './get-service-key';

/**
 * Per-user service keys (.agents/notes/requirements/service-keys.md), under
 * the keychain router so MCP projection gates every procedure
 * (secret-touching, two-step confirmation). Status only ever leaves
 * the server: configured, hint, non-secret config, updated-at.
 */

const serviceInput = z.enum(SERVICE_KEY_SERVICES);

async function listStatus(userId: string) {
  const db = requireDb();
  const rows = await db.select().from(serviceKeys).where(eq(serviceKeys.userId, userId));
  return SERVICE_KEY_SERVICES.map((service) => {
    const row = rows.find((entry) => entry.service === service);
    // Scrobble readiness: token saved (ListenBrainz) or session key
    // authorised (Last.fm/Libre.fm). Decrypted only to check shape;
    // the value itself never leaves the server.
    let connected = Boolean(row);
    if (row && service === 'opensubtitles') {
      try {
        const credential = decodeOpenSubtitlesCredential(decryptPassword(row.valueEncrypted));
        const { username } = resolveOpenSubtitlesConfig(row.config);
        connected = Boolean(credential.apiKey && username && credential.password);
      } catch (error) {
        ignoreCaughtError(
          'row in service key procedures',
          error,
          'optional status query; the fallback reports unknown',
        );
        connected = false;
      }
    }
    if (row && isScrobbleService(service)) {
      try {
        const credential = decodeScrobbleCredential(decryptPassword(row.valueEncrypted));
        connected =
          SCROBBLE_SERVICE_INFO[service].kind === 'listenbrainz'
            ? Boolean(credential.token)
            : Boolean(credential.sessionKey);
      } catch (error) {
        ignoreCaughtError(
          'row in service key procedures',
          error,
          'undecryptable credential reads as not connected',
        );
        connected = false;
      }
    }
    return {
      service,
      configured: Boolean(row),
      connected,
      hint: row?.hint ?? null,
      config: (row?.config ?? {}) as Record<string, unknown>,
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  });
}

function validatedConfig(service: ServiceKeyService, config: unknown): Record<string, unknown> {
  if (service === 'ai-provider') {
    try {
      return aiProviderConfigRecord(resolveAiProviderConfig(config));
    } catch (error) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: error instanceof Error ? error.message : 'Invalid AI provider config',
      });
    }
  }
  if (service === 'opensubtitles') {
    try {
      return openSubtitlesConfigRecord(resolveOpenSubtitlesConfig(config));
    } catch (error) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: error instanceof Error ? error.message : 'Invalid OpenSubtitles config',
      });
    }
  }
  if (isScrobbleService(service)) {
    try {
      return scrobbleConfigRecord(resolveScrobbleConfig(service, config));
    } catch (error) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: error instanceof Error ? error.message : 'Invalid scrobble config',
      });
    }
  }
  return {};
}

/**
 * Validate the encrypted-value payload per service. Scrobble values
 * are the encoded credential: ListenBrainz needs its token,
 * Last.fm/Libre.fm their shared secret (the session key arrives via
 * the auth flow and is preserved across secret replacement by the
 * caller merging before save). The hint masks the secret part.
 */
function validatedValue(service: ServiceKeyService, raw: string): { value: string; hint: string } {
  if (service === 'opensubtitles') {
    const credential = decodeOpenSubtitlesCredential(raw.trim());
    const apiKey = normalizeServiceKeyValue(credential.apiKey ?? '');
    const password = credential.password;
    if (password !== undefined && (password.length < 1 || password.length > 512)) {
      throw new Error('That OpenSubtitles password looks wrong — paste it again.');
    }
    return {
      value: encodeOpenSubtitlesCredential(password ? { apiKey, password } : { apiKey }),
      hint: serviceKeyHint(apiKey),
    };
  }
  if (isScrobbleService(service)) {
    const credential = decodeScrobbleCredential(raw.trim());
    if (SCROBBLE_SERVICE_INFO[service].kind === 'listenbrainz') {
      const token = normalizeServiceKeyValue(credential.token ?? '');
      return { value: encodeScrobbleCredential({ token }), hint: serviceKeyHint(token) };
    }
    const sharedSecret = normalizeServiceKeyValue(credential.sharedSecret ?? '');
    const sessionKey = credential.sessionKey
      ? normalizeServiceKeyValue(credential.sessionKey)
      : undefined;
    return {
      value: encodeScrobbleCredential(sessionKey ? { sharedSecret, sessionKey } : { sharedSecret }),
      hint: serviceKeyHint(sessionKey ?? sharedSecret),
    };
  }
  const value = normalizeServiceKeyValue(raw);
  return { value, hint: serviceKeyHint(value) };
}

export const serviceKeyProcedures = t.router({
  list: protectedProcedure.query(({ ctx }) => listStatus(ctx.session.user.id)),

  set: protectedProcedure
    .input(
      z.object({
        service: serviceInput,
        value: z.string().max(1024),
        config: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let validated: { value: string; hint: string };
      try {
        validated = validatedValue(input.service, input.value);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Invalid key',
        });
      }
      // Replacing an audioscrobbler shared secret keeps the authorised
      // session key unless the save carries a new one.
      if (isScrobbleService(input.service)) {
        const credential = decodeScrobbleCredential(validated.value);
        if (credential.sharedSecret && !credential.sessionKey) {
          const existing = await getServiceKey(ctx.session.user.id, input.service);
          const previous = existing ? decodeScrobbleCredential(existing.value) : {};
          if (previous.sessionKey) {
            validated = {
              value: encodeScrobbleCredential({ ...credential, sessionKey: previous.sessionKey }),
              hint: serviceKeyHint(previous.sessionKey),
            };
          }
        }
      }
      // Replacing the OpenSubtitles API key keeps the saved account
      // password unless the save carries a new one; a password needs
      // its username beside it for the download login.
      if (input.service === 'opensubtitles') {
        const credential = decodeOpenSubtitlesCredential(validated.value);
        if (!credential.password) {
          const existing = await getServiceKey(ctx.session.user.id, input.service);
          const previous = existing ? decodeOpenSubtitlesCredential(existing.value) : {};
          if (previous.password) {
            validated = {
              value: encodeOpenSubtitlesCredential({ ...credential, password: previous.password }),
              hint: validated.hint,
            };
          }
        }
        const finalCredential = decodeOpenSubtitlesCredential(validated.value);
        const { username } = resolveOpenSubtitlesConfig(input.config ?? {});
        if (finalCredential.password && !username) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'OpenSubtitles downloads need the account username beside the password.',
          });
        }
      }
      const config = validatedConfig(input.service, input.config ?? {});
      const db = requireDb();
      const now = new Date();
      const values = {
        userId: ctx.session.user.id,
        service: input.service,
        valueEncrypted: encryptPassword(validated.value),
        hint: validated.hint,
        config,
        updatedAt: now,
      };
      await db
        .insert(serviceKeys)
        .values({ ...values, createdAt: now })
        .onConflictDoUpdate({
          target: [serviceKeys.userId, serviceKeys.service],
          set: values,
        });
      if (input.service === 'opensubtitles') {
        await removeLegacyOpenSubtitlesFile(ctx.session.user.id);
      }
      return listStatus(ctx.session.user.id);
    }),

  /** Audioscrobbler token flow start: authorisation URL + token. */
  scrobbleAuthStart: protectedProcedure
    .input(z.object({ service: serviceInput }))
    .mutation(async ({ ctx, input }) => {
      if (!isScrobbleService(input.service) || input.service === 'listenbrainz') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Only Last.fm and Libre.fm use the authorisation token flow',
        });
      }
      return audioscrobblerAuthStart(input.service, ctx.session.user.id);
    }),

  /** Token flow finish: store the session key + username from getSession. */
  scrobbleAuthFinish: protectedProcedure
    .input(z.object({ service: serviceInput, token: z.string().min(1).max(512) }))
    .mutation(async ({ ctx, input }) => {
      if (!isScrobbleService(input.service) || input.service === 'listenbrainz') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Only Last.fm and Libre.fm use the authorisation token flow',
        });
      }
      const userId = ctx.session.user.id;
      const { sessionKey, username } = await audioscrobblerAuthFinish(
        input.service,
        userId,
        input.token.trim(),
      );
      const existing = await getServiceKey(userId, input.service);
      const credential = existing ? decodeScrobbleCredential(existing.value) : {};
      const config = scrobbleConfigRecord(
        resolveScrobbleConfig(input.service, {
          ...((existing?.config ?? {}) as Record<string, unknown>),
          username: username || undefined,
        }),
      );
      const db = requireDb();
      const now = new Date();
      const values = {
        userId,
        service: input.service,
        valueEncrypted: encryptPassword(encodeScrobbleCredential({ ...credential, sessionKey })),
        hint: serviceKeyHint(sessionKey),
        config,
        updatedAt: now,
      };
      await db
        .insert(serviceKeys)
        .values({ ...values, createdAt: now })
        .onConflictDoUpdate({ target: [serviceKeys.userId, serviceKeys.service], set: values });
      return listStatus(userId);
    }),

  /** Live-check the saved OpenSubtitles key/account; status only. */
  test: protectedProcedure
    .input(z.object({ service: serviceInput }))
    .mutation(async ({ ctx, input }) => {
      if (input.service !== 'opensubtitles') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Connection testing is available for OpenSubtitles',
        });
      }
      const resolved = await resolveOpenSubtitlesCredentials(ctx.session.user.id);
      return testOpenSubtitlesConnection(resolved);
    }),

  remove: protectedProcedure
    .input(z.object({ service: serviceInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(serviceKeys)
        .where(
          and(eq(serviceKeys.userId, ctx.session.user.id), eq(serviceKeys.service, input.service)),
        );
      if (input.service === 'opensubtitles') {
        await removeLegacyOpenSubtitlesFile(ctx.session.user.id);
      }
      return listStatus(ctx.session.user.id);
    }),
});
