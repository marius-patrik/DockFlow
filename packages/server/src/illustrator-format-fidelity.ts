import { auditSvg } from '@dockflow/plugin-vector/functions/illustrator/audit-svg';
import { bestClipboardFormat } from '@dockflow/plugin-vector/functions/illustrator/best-clipboard-format';
import { canonicalSerialize } from '@dockflow/plugin-vector/functions/illustrator/canonical-serialize';
import { contentHash } from '@dockflow/plugin-vector/functions/illustrator/content-hash';
import { detectFormat } from '@dockflow/plugin-vector/functions/illustrator/detect-format';
import { formatEntry } from '@dockflow/plugin-vector/functions/illustrator/format-entry';
import {
  CLIPBOARD_FORMATS,
  FORMAT_FIDELITY_CATALOGUE,
  FORMAT_MATRIX,
} from '@dockflow/plugin-vector/functions/illustrator/format-fidelity';
import { legacyStatus } from '@dockflow/plugin-vector/functions/illustrator/legacy-status';
import { placedFileMatrix } from '@dockflow/plugin-vector/functions/illustrator/placed-file-matrix';
import { roundTripDiff } from '@dockflow/plugin-vector/functions/illustrator/round-trip-diff';
import { summariseImportReport } from '@dockflow/plugin-vector/functions/illustrator/summarise-import-report';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/** Illustrator slice-32 procedures (parity §26 formats), auto-MCP. */
export const illustratorFormatFidelityProcedures = {
  formatFidelityCatalogue: protectedProcedure.query(async () => ({
    items: FORMAT_FIDELITY_CATALOGUE,
    matrix: FORMAT_MATRIX,
    clipboard: CLIPBOARD_FORMATS,
    placed: placedFileMatrix(),
  })),
  formatFidelityOp: protectedProcedure
    .input(
      z.object({
        op: z.enum([
          'matrix',
          'detect',
          'audit-svg',
          'diff',
          'canonical',
          'report',
          'clipboard',
          'placed',
          'legacy',
        ]),
        id: z.string().max(100).optional(),
        fileName: z.string().max(500).optional(),
        base64: z.string().max(2_000_000).optional(),
        svg: z.string().max(2_000_000).optional(),
        before: z.unknown().optional(),
        after: z.unknown().optional(),
        conversions: z.array(z.string().max(1000)).max(1000).optional(),
        target: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      switch (input.op) {
        case 'matrix':
          return { entry: formatEntry(input.id ?? ''), matrix: FORMAT_MATRIX };
        case 'detect': {
          const bytes = input.base64
            ? new Uint8Array(Buffer.from(input.base64, 'base64'))
            : new Uint8Array();
          return detectFormat(bytes, input.fileName ?? '');
        }
        case 'audit-svg':
          return { audit: auditSvg(input.svg ?? '') };
        case 'diff':
          return { diff: roundTripDiff(input.before, input.after) };
        case 'canonical': {
          const canonical = canonicalSerialize(input.before ?? null);
          return { canonical, hash: contentHash(canonical), bytes: canonical.length };
        }
        case 'report':
          return { report: summariseImportReport(input.conversions ?? []) };
        case 'clipboard':
          return {
            formats: CLIPBOARD_FORMATS,
            best: bestClipboardFormat(input.target ?? ''),
          };
        case 'placed':
          return { placed: placedFileMatrix() };
        case 'legacy':
          return { legacy: legacyStatus(input.id ?? '') };
      }
    }),
};
