import { serviceKeys } from '@dockflow/client/db/tables/service-keys';
import { aiProviderConfigRecord } from '@dockflow/client/lib/service-keys/ai-provider-config-record';
import { normalizeServiceKeyValue } from '@dockflow/client/lib/service-keys/normalize-service-key-value';
import { resolveAiProviderConfig } from '@dockflow/client/lib/service-keys/resolve-ai-provider-config';
import { serviceKeyHint } from '@dockflow/client/lib/service-keys/service-key-hint';
import {
  SERVICE_KEY_SERVICES,
  type ServiceKeyService,
} from '@dockflow/client/lib/service-keys/service-key-types';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { encryptPassword } from '../db-drivers';
import { protectedProcedure, requireDb, t } from '../procedure';

/**
 * Per-user service keys (.agents/notes/plans/service-keys.md), under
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
    return {
      service,
      configured: Boolean(row),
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
  return {};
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
      let value: string;
      try {
        value = normalizeServiceKeyValue(input.value);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Invalid key',
        });
      }
      const config = validatedConfig(input.service, input.config ?? {});
      const db = requireDb();
      const now = new Date();
      const values = {
        userId: ctx.session.user.id,
        service: input.service,
        valueEncrypted: encryptPassword(value),
        hint: serviceKeyHint(value),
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
      return listStatus(ctx.session.user.id);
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
      return listStatus(ctx.session.user.id);
    }),
});
