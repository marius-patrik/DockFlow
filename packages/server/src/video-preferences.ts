import {
  deriveVideoPreferenceEffects,
  diffVideoPreferences,
  exportVideoPreferences,
  groupVideoPreferences,
  importVideoPreferences,
  normalizeVideoPreferences,
  resetVideoPreferences,
  searchVideoPreferences,
  VIDEO_PREFERENCE_AREAS,
  VIDEO_PREFERENCES,
} from '@dockflow/client/lib/video-preferences';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 16 (parity §17 Preferences): catalogue + pure transforms
 * over the canonical `video.*` settings keys. Persistence itself rides
 * the settings record (localStorage + Postgres per account, profile
 * `video.json` layer for defaults); these procedures give agents the
 * same catalogue/validate/reset/import/export surface as the panel
 * (auto-MCP via video.*). No media access, so protected not host-gated.
 */

const valuesInput = z.record(z.string().max(80), z.unknown()).default({});

export const videoPreferenceProcedures = {
  preferencesCatalogue: protectedProcedure.query(() => ({
    areas: groupVideoPreferences().map((group) => ({
      area: group.area,
      label: group.label,
      count: group.entries.length,
    })),
    preferences: VIDEO_PREFERENCES,
    persistence:
      'video.* settings keys (per account, localStorage + Postgres); profile video.json layer sets defaults',
  })),
  preferencesValidate: protectedProcedure
    .input(z.object({ values: valuesInput }))
    .mutation(({ input }) => {
      const values = normalizeVideoPreferences(input.values);
      return {
        values,
        diff: diffVideoPreferences(values),
        effects: deriveVideoPreferenceEffects(values),
      };
    }),
  preferencesReset: protectedProcedure
    .input(
      z.object({
        values: valuesInput,
        area: z.enum([...VIDEO_PREFERENCE_AREAS, 'all']).default('all'),
      }),
    )
    .mutation(({ input }) => ({
      values: resetVideoPreferences(normalizeVideoPreferences(input.values), input.area),
      area: input.area,
    })),
  preferencesExport: protectedProcedure
    .input(z.object({ values: valuesInput }))
    .mutation(({ input }) => exportVideoPreferences(normalizeVideoPreferences(input.values))),
  preferencesImport: protectedProcedure
    .input(z.object({ document: z.unknown() }))
    .mutation(({ input }) => importVideoPreferences(input.document)),
  preferencesSearch: protectedProcedure
    .input(z.object({ query: z.string().max(200).default('') }))
    .query(({ input }) => ({ results: searchVideoPreferences(input.query) })),
};
