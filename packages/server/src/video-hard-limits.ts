import { assessHardLimits, VIDEO_HARD_LIMITS } from '@dockflow/client/lib/video-hard-limits';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 27 (parity §30): hard-limits catalogue + probe
 * assessment. Auto-MCP; decisions come from the pure engine.
 */
export const videoHardLimitsProcedures = {
  hardLimitsCatalogue: protectedProcedure.query(() => ({
    limits: VIDEO_HARD_LIMITS,
  })),
  hardLimitsAssess: protectedProcedure
    .input(
      z.object({
        shell: z.enum(['web', 'tauri', 'unknown']).default('unknown'),
        emeKeySystems: z.array(z.string().max(80)).max(16).default([]),
        hardwareDecode: z.record(z.string().max(40), z.boolean()).default({}),
        bitstreamPassthrough: z.boolean().default(false),
      }),
    )
    .query(({ input }) => ({ verdicts: assessHardLimits(input) })),
};
