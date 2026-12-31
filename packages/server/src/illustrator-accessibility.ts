import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { ACCESSIBILITY_CATALOGUE } from '@dockflow/plugin-vector/functions/illustrator/accessibility';
import { accessibilityTree } from '@dockflow/plugin-vector/functions/illustrator/accessibility-tree';
import { altTextAudit } from '@dockflow/plugin-vector/functions/illustrator/alt-text-audit';
import { announce } from '@dockflow/plugin-vector/functions/illustrator/announce';
import { commentPinList } from '@dockflow/plugin-vector/functions/illustrator/comment-pin-list';
import { contrastPresets } from '@dockflow/plugin-vector/functions/illustrator/contrast-presets';
import { editAnchor } from '@dockflow/plugin-vector/functions/illustrator/edit-anchor';
import { jumpToLetter } from '@dockflow/plugin-vector/functions/illustrator/jump-to-letter';
import { keyboardNavStops } from '@dockflow/plugin-vector/functions/illustrator/keyboard-nav-stops';
import type { Subpath } from '@dockflow/plugin-vector/functions/illustrator/model';
import { navigateStops } from '@dockflow/plugin-vector/functions/illustrator/navigate-stops';
import { nextUnresolvedPin } from '@dockflow/plugin-vector/functions/illustrator/next-unresolved-pin';
import { validateGuideColour } from '@dockflow/plugin-vector/functions/illustrator/validate-guide-colour';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Illustrator slice-30 procedures (parity §24 Accessibility), auto-MCP. */
const documentInput = jsonObjectWithinBytes(4 * 1024 * 1024);

export const illustratorAccessibilityProcedures = {
  accessibilityCatalogue: protectedProcedure.query(async () => ({
    items: ACCESSIBILITY_CATALOGUE,
    presets: contrastPresets(),
  })),
  accessibilityOp: protectedProcedure
    .input(
      z.object({
        op: z.enum([
          'tree',
          'stops',
          'navigate',
          'jump',
          'announce',
          'audit',
          'validate-colour',
          'edit-anchor',
          'comments',
        ]),
        document: documentInput.optional(),
        currentId: z.string().max(200).nullable().optional(),
        direction: z.enum(['next', 'previous', 'first', 'last']).optional(),
        letter: z.string().max(4).optional(),
        locale: z.enum(['en', 'cs', 'sk']).optional(),
        event: z.record(z.string(), z.unknown()).optional(),
        colour: z.string().max(20).optional(),
        subpaths: z.array(z.unknown()).max(200).optional(),
        subpathIndex: z.number().int().min(0).max(1000).optional(),
        anchorIndex: z.number().int().min(0).max(10000).optional(),
        dx: z.number().finite().optional(),
        dy: z.number().finite().optional(),
        x: z.number().finite().optional(),
        y: z.number().finite().optional(),
        handle: z.enum(['in', 'out']).optional(),
        pins: z
          .array(
            z.object({
              id: z.string().max(200),
              text: z.string().max(2000),
              resolved: z.boolean(),
              x: z.number().finite(),
              y: z.number().finite(),
            }),
          )
          .max(1000)
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = (input.document ?? {}) as Parameters<typeof accessibilityTree>[0];
      switch (input.op) {
        case 'tree':
          return { tree: accessibilityTree(doc) };
        case 'stops':
          return { stops: keyboardNavStops(doc) };
        case 'navigate': {
          const stops = keyboardNavStops(doc);
          const stop = navigateStops(stops, input.currentId ?? null, input.direction ?? 'next');
          return {
            stop,
            announcement: stop
              ? announce(
                  {
                    type: 'selection',
                    name: stop.name,
                    kind: stop.kind,
                    position: stop.position,
                    total: stop.total,
                  },
                  input.locale ?? 'en',
                )
              : announce({ type: 'boundary' }, input.locale ?? 'en'),
          };
        }
        case 'jump': {
          const stops = keyboardNavStops(doc);
          const stop = jumpToLetter(stops, input.currentId ?? null, input.letter ?? '');
          return { stop };
        }
        case 'announce':
          return {
            text: announce(
              (input.event ?? { type: 'boundary' }) as Parameters<typeof announce>[0],
              input.locale ?? 'en',
            ),
          };
        case 'audit':
          return { audit: altTextAudit(doc) };
        case 'validate-colour':
          return { result: validateGuideColour(input.colour ?? '') };
        case 'edit-anchor': {
          const edit =
            input.x !== undefined && input.y !== undefined
              ? omitUndefined({
                  kind: 'set' as const,
                  x: input.x,
                  y: input.y,
                  handle: input.handle,
                })
              : omitUndefined({
                  kind: 'nudge' as const,
                  dx: input.dx ?? 0,
                  dy: input.dy ?? 0,
                  handle: input.handle,
                });
          return {
            result: editAnchor(
              (input.subpaths ?? []) as Subpath[],
              input.subpathIndex ?? 0,
              input.anchorIndex ?? 0,
              edit,
            ),
          };
        }
        case 'comments': {
          const pins = input.pins ?? [];
          return {
            pins: commentPinList(pins),
            nextUnresolved: nextUnresolvedPin(pins, input.currentId ?? null),
          };
        }
      }
    }),
};
