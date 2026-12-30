import { chainCost } from '@dockflow/client/lib/chain-cost';
import { liveAdjustmentCssFilter } from '@dockflow/client/lib/live-adjustment-css-filter';
import { normaliseChain } from '@dockflow/client/lib/normalise-chain';
import { parseChainPreset } from '@dockflow/client/lib/parse-chain-preset';
import { searchVideoEffects } from '@dockflow/client/lib/search-video-effects';
import { splitPreviewPlan } from '@dockflow/client/lib/split-preview-plan';
import { VIDEO_CHAIN_PRESETS } from '@dockflow/client/lib/video-effects';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 31 (parity §34): effects catalogue + chain evaluation.
 * Auto-MCP; decisions come from the pure engine.
 */
const chainInput = z
  .array(
    z.object({
      id: z.string().max(80),
      bypassed: z.boolean().default(false),
    }),
  )
  .max(64)
  .default([]);

export const videoEffectProcedures = {
  effectsCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(120).default('') }).default({ query: '' }))
    .query(({ input }) => ({
      effects: searchVideoEffects(input.query),
      presets: VIDEO_CHAIN_PRESETS,
    })),
  effectsChainEvaluate: protectedProcedure
    .input(
      z.object({
        chain: chainInput,
        width: z.number().int().min(16).max(15360).default(1920),
        height: z.number().int().min(16).max(8640).default(1080),
        fps: z.number().min(1).max(240).default(30),
        splitPercent: z.number().min(0).max(100).default(50),
        adjustments: z
          .object({
            brightness: z.number().min(-1).max(1).default(0),
            contrast: z.number().min(0).max(3).default(1),
            saturation: z.number().min(0).max(3).default(1),
            gamma: z.number().min(0.1).max(10).default(1),
            hue: z.number().min(-180).max(180).default(0),
          })
          .prefault({}),
        presetJson: z.string().max(8192).default(''),
      }),
    )
    .query(({ input }) => {
      const chain = normaliseChain(input.chain);
      return {
        chain,
        cost: chainCost(chain, input),
        split: splitPreviewPlan(input.splitPercent),
        liveCssFilter: liveAdjustmentCssFilter(input.adjustments) ?? null,
        preset: input.presetJson ? parseChainPreset(input.presetJson) : null,
      };
    }),
};
