import { budgetVerdict } from '@dockflow/plugin-vector/functions/illustrator/budget-verdict';
import { corpusCoverage } from '@dockflow/plugin-vector/functions/illustrator/corpus-coverage';
import { performanceFixture } from '@dockflow/plugin-vector/functions/illustrator/performance-fixture';
import { plateDiff } from '@dockflow/plugin-vector/functions/illustrator/plate-diff';
import { roundTripHarness } from '@dockflow/plugin-vector/functions/illustrator/round-trip-harness';
import { typeDiff } from '@dockflow/plugin-vector/functions/illustrator/type-diff';
import { validateLedger } from '@dockflow/plugin-vector/functions/illustrator/validate-ledger';
import {
  FIXTURE_CORPUS,
  REGRESSION_SUITE,
} from '@dockflow/plugin-vector/functions/illustrator/verification';
import { visualDiff } from '@dockflow/plugin-vector/functions/illustrator/visual-diff';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/** Illustrator slice-34 procedures (parity §28 verification), auto-MCP. */
export const illustratorVerificationProcedures = {
  verificationCatalogue: protectedProcedure.query(async () => ({
    corpus: FIXTURE_CORPUS,
    coverage: corpusCoverage(),
    suite: REGRESSION_SUITE,
    performance: performanceFixture(),
  })),
  verificationOp: protectedProcedure
    .input(
      z.object({
        op: z.enum([
          'coverage',
          'round-trip',
          'visual',
          'plates',
          'type',
          'ledger',
          'performance',
          'budget',
        ]),
        before: z.unknown().optional(),
        after: z.unknown().optional(),
        a: z.array(z.number()).max(4_000_000).optional(),
        b: z.array(z.number()).max(4_000_000).optional(),
        tolerance: z.number().min(0).max(255).optional(),
        platesA: z.record(z.string(), z.array(z.number()).max(1_000_000)).optional(),
        platesB: z.record(z.string(), z.array(z.number()).max(1_000_000)).optional(),
        glyphsA: z
          .array(z.object({ char: z.string().max(8), x: z.number(), y: z.number() }))
          .max(100_000)
          .optional(),
        glyphsB: z
          .array(z.object({ char: z.string().max(8), x: z.number(), y: z.number() }))
          .max(100_000)
          .optional(),
        ledger: z
          .array(
            z.object({
              box: z.string().max(500),
              method: z.string().max(500),
              date: z.string().max(20),
            }),
          )
          .max(10_000)
          .optional(),
        objects: z.number().int().min(0).max(100_000).optional(),
        measured: z.record(z.string(), z.number()).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      switch (input.op) {
        case 'coverage':
          return { coverage: corpusCoverage() };
        case 'round-trip':
          return { harness: roundTripHarness(input.before, input.after) };
        case 'visual':
          return { diff: visualDiff(input.a ?? [], input.b ?? [], input.tolerance ?? 0) };
        case 'plates':
          return {
            diff: plateDiff(input.platesA ?? {}, input.platesB ?? {}, input.tolerance ?? 0),
          };
        case 'type':
          return { diff: typeDiff(input.glyphsA ?? [], input.glyphsB ?? []) };
        case 'ledger':
          return { ledger: validateLedger(input.ledger ?? []) };
        case 'performance':
          return { performance: performanceFixture(input.objects ?? 10_000) };
        case 'budget':
          return { verdict: budgetVerdict(input.measured ?? {}) };
      }
    }),
};
