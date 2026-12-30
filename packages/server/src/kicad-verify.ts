/**
 * Verification router (slice 20, §14/§15): file-format detection and
 * upgrade reports, round-trip fidelity, semantic diff, golden-file
 * comparison and the fixture verification harness. Auto-projected as
 * `kicad.verify.*` MCP tools over the same pure engine the panel uses.
 */

import { compareGolden } from '@dockflow/client/lib/kicad/compare-golden';
import { detectKicadFile } from '@dockflow/client/lib/kicad/detect-kicad-file';
import { KICAD_FIXTURES } from '@dockflow/client/lib/kicad/round-trip';
import { roundTripFile } from '@dockflow/client/lib/kicad/round-trip-file';
import { runVerification } from '@dockflow/client/lib/kicad/run-verification';
import { semanticDiff } from '@dockflow/client/lib/kicad/semantic-diff';
import { svgStructureDiff } from '@dockflow/client/lib/kicad/svg-structure-diff';
import { upgradeReport } from '@dockflow/client/lib/kicad/upgrade-report';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const fileInput = z.object({
  name: z.string().max(255),
  text: z.string().max(8_000_000),
});

export const kicadVerifyRouter = t.router({
  detect: protectedProcedure.input(fileInput).query(({ input }) => ({
    info: detectKicadFile(input.name, input.text),
    upgrade: upgradeReport(input.name, input.text),
  })),
  roundTrip: protectedProcedure.input(fileInput).mutation(({ input }) => {
    const { output, ...report } = roundTripFile(input.name, input.text);
    return { ...report, outputBytes: output.length, output };
  }),
  semanticDiff: protectedProcedure
    .input(z.object({ before: z.string().max(8_000_000), after: z.string().max(8_000_000) }))
    .query(({ input }) => semanticDiff(input.before, input.after)),
  compareGolden: protectedProcedure
    .input(
      z.object({
        name: z.string().max(255),
        expected: z.string().max(8_000_000),
        actual: z.string().max(8_000_000),
      }),
    )
    .query(({ input }) => compareGolden(input.name, input.expected, input.actual)),
  svgDiff: protectedProcedure
    .input(z.object({ expected: z.string().max(4_000_000), actual: z.string().max(4_000_000) }))
    .query(({ input }) => svgStructureDiff(input.expected, input.actual)),
  fixtures: protectedProcedure.query(() =>
    KICAD_FIXTURES.map((fixture) => ({
      name: fixture.name,
      verifies: fixture.verifies,
      bytes: fixture.text.length,
    })),
  ),
  run: protectedProcedure.mutation(() => runVerification()),
});
