import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { fetchUpstream } from '../fetch-upstream';
import { protectedProcedure, t } from '../procedure';
import { checkHibpRateLimit } from './check-hibp-rate-limit';

export const hibpProcedures = t.router({
  /**
   * HIBP range proxy. Input is exactly the 5-char SHA-1 prefix; the
   * response body (suffix:count lines, padded) is returned verbatim for
   * client-side suffix matching.
   */
  range: protectedProcedure
    .input(z.object({ prefix: z.string().regex(/^[0-9A-F]{5}$/) }))
    .query(async ({ ctx, input }) => {
      checkHibpRateLimit(ctx.session.user.id);
      let result: Awaited<ReturnType<typeof fetchUpstream>>;
      try {
        result = await fetchUpstream(`https://api.pwnedpasswords.com/range/${input.prefix}`, {
          headers: [
            ['add-padding', 'true'],
            ['user-agent', 'Dockflow-Keychain'],
          ],
          maxBytes: 4 * 1024 * 1024,
          timeoutMs: 15_000,
        });
      } catch {
        throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Breach database unreachable' });
      }
      if (result.status < 200 || result.status >= 300) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: `Breach database returned ${result.status}`,
        });
      }
      return { body: Buffer.from(result.body).toString('utf8') };
    }),
});
