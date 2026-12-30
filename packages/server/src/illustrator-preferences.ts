import { constrainSnapAngle } from '@dockflow/client/lib/illustrator/constrain-snap-angle';
import { convertUnit } from '@dockflow/client/lib/illustrator/convert-unit';
import { exportPreferences } from '@dockflow/client/lib/illustrator/export-preferences';
import { historyCap } from '@dockflow/client/lib/illustrator/history-cap';
import { importPreferences } from '@dockflow/client/lib/illustrator/import-preferences';
import { isGreeked } from '@dockflow/client/lib/illustrator/is-greeked';
import { normalizePreferencesStrict } from '@dockflow/client/lib/illustrator/normalize-preferences-strict';
import { nudgeDistance } from '@dockflow/client/lib/illustrator/nudge-distance';
import { preferenceDiff } from '@dockflow/client/lib/illustrator/preference-diff';
import { preferenceFieldCount } from '@dockflow/client/lib/illustrator/preference-field-count';
import { PREFERENCE_CATALOGUE } from '@dockflow/client/lib/illustrator/preferences';
import { resetPreferences } from '@dockflow/client/lib/illustrator/reset-preferences';
import { richBlack } from '@dockflow/client/lib/illustrator/rich-black';
import { scratchQuotaCheck } from '@dockflow/client/lib/illustrator/scratch-quota-check';
import { searchPreferences } from '@dockflow/client/lib/illustrator/search-preferences';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Illustrator slice-29 procedures (parity §23 Preferences), auto-MCP. */
const preferencesInput = jsonObjectWithinBytes(256 * 1024);

export const illustratorPreferencesProcedures = {
  preferencesCatalogue: protectedProcedure.query(async () => ({
    sections: PREFERENCE_CATALOGUE,
    fieldCount: preferenceFieldCount(),
  })),
  preferencesOp: protectedProcedure
    .input(
      z.object({
        op: z.enum(['normalize', 'diff', 'reset', 'export', 'import', 'search', 'derived']),
        preferences: preferencesInput.optional(),
        section: z.string().max(100).optional(),
        json: z.string().max(262144).optional(),
        query: z.string().max(200).optional(),
        angle: z.number().finite().optional(),
        fontSizePt: z.number().finite().optional(),
        usedMb: z.number().finite().optional(),
        convert: z
          .object({
            value: z.number().finite(),
            from: z.string().max(10),
            to: z.string().max(10),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const prefs = normalizePreferencesStrict(input.preferences ?? {});
      switch (input.op) {
        case 'normalize':
          return { preferences: prefs };
        case 'diff':
          return { changes: preferenceDiff(prefs) };
        case 'reset':
          return { preferences: resetPreferences(prefs, input.section) };
        case 'export':
          return { json: exportPreferences(prefs) };
        case 'import':
          return { preferences: importPreferences(input.json ?? '{}') };
        case 'search':
          return { fields: searchPreferences(input.query ?? '') };
        case 'derived':
          return {
            nudge: nudgeDistance(prefs, false),
            nudgeShift: nudgeDistance(prefs, true),
            snappedAngle: constrainSnapAngle(prefs, input.angle ?? 0),
            greeked: isGreeked(prefs, input.fontSizePt ?? 12),
            historyCap: historyCap(prefs),
            blackDisplay: richBlack(prefs, 'display'),
            blackExport: richBlack(prefs, 'export'),
            quota: scratchQuotaCheck(prefs, input.usedMb ?? 0),
            hyphenation: vectorHyphenation(prefs, { hyphenate: false, language: 'en' }),
            pluginsFolder: vectorPluginsFolder(prefs),
            converted: input.convert
              ? convertUnit(input.convert.value, input.convert.from, input.convert.to)
              : null,
          };
      }
    }),
};
