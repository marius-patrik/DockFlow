/**
 * KiCad design-block procedures (slice 34): create/place blocks,
 * library search/upsert/remove/parse/serialize, schematic cleanup and
 * grid alignment. Spread into the kicad router as
 * `kicad.designBlocks.*`, auto-MCP.
 */

import { alignSchematicToGrid } from '@dockflow/client/lib/kicad/align-schematic-to-grid';
import { cleanupSchematic } from '@dockflow/client/lib/kicad/cleanup-schematic';
import { createDesignBlock } from '@dockflow/client/lib/kicad/create-design-block';
import { gridAlignmentReport } from '@dockflow/client/lib/kicad/grid-alignment-report';
import { parseDesignBlockLibrary } from '@dockflow/client/lib/kicad/parse-design-block-library';
import { placeDesignBlock } from '@dockflow/client/lib/kicad/place-design-block';
import { removeDesignBlock } from '@dockflow/client/lib/kicad/remove-design-block';
import type { DesignBlock } from '@dockflow/client/lib/kicad/schematic-design-blocks';
import { searchDesignBlocks } from '@dockflow/client/lib/kicad/search-design-blocks';
import { serializeDesignBlockLibrary } from '@dockflow/client/lib/kicad/serialize-design-block-library';
import { upsertDesignBlock } from '@dockflow/client/lib/kicad/upsert-design-block';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const strip = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  embeddedSymbols: undefined,
  preserved: undefined,
});
const blockInput = z
  .object({
    id: z.string().max(64),
    name: z.string().max(200),
    symbols: z.array(z.unknown()).max(10000),
    wires: z.array(z.unknown()).max(20000),
  })
  .passthrough();
const libraryInput = z.array(blockInput).max(1000);

export const kicadDesignBlocksRouter = t.router({
  create: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuids: z.array(z.string().max(64)).max(10000).default([]),
        name: z.string().min(1).max(200),
        description: z.string().max(1000).optional(),
        scope: z.enum(['project', 'account']).optional(),
      }),
    )
    .mutation(({ input }) => ({
      block: createDesignBlock(toSchematic(input.schematic), input.uuids, omitUndefined(input)),
    })),
  place: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        block: blockInput,
        x: z.number().optional(),
        y: z.number().optional(),
        keepAnnotation: z.boolean().optional(),
        instanceFields: z
          .record(z.string().max(64), z.record(z.string().max(80), z.string().max(2000)))
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = placeDesignBlock(
        toSchematic(input.schematic),
        input.block as unknown as DesignBlock,
        omitUndefined(input),
      );
      return {
        schematic: strip(result.schematic),
        newUuids: result.newUuids,
        referenceMap: result.referenceMap,
      };
    }),
  library: protectedProcedure
    .input(
      z.discriminatedUnion('op', [
        z.object({ op: z.literal('search'), library: libraryInput, query: z.string().max(200) }),
        z.object({ op: z.literal('upsert'), library: libraryInput, block: blockInput }),
        z.object({ op: z.literal('remove'), library: libraryInput, id: z.string().max(64) }),
        z.object({ op: z.literal('serialize'), library: libraryInput }),
        z.object({ op: z.literal('parse'), text: z.string().max(4 * 1024 * 1024) }),
      ]),
    )
    .mutation(({ input }) => {
      if (input.op === 'parse') return { library: parseDesignBlockLibrary(input.text) };
      const library = input.library as unknown as DesignBlock[];
      if (input.op === 'search') return { library: searchDesignBlocks(library, input.query) };
      if (input.op === 'upsert')
        return { library: upsertDesignBlock(library, input.block as unknown as DesignBlock) };
      if (input.op === 'remove') return { library: removeDesignBlock(library, input.id) };
      return { text: serializeDesignBlockLibrary(library) };
    }),
  cleanup: protectedProcedure
    .input(z.object({ schematic: schematicInput, dryRun: z.boolean().optional() }))
    .mutation(({ input }) => {
      const result = cleanupSchematic(
        toSchematic(input.schematic),
        omitUndefined({ dryRun: input.dryRun }),
      );
      return { schematic: strip(result.schematic), report: result.report };
    }),
  gridAlignment: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        gridMm: z.number().min(0.01).max(100).optional(),
        apply: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const schematic = toSchematic(input.schematic);
      if (!input.apply) return { items: gridAlignmentReport(schematic, input.gridMm) };
      const result = alignSchematicToGrid(schematic, input.gridMm);
      return { schematic: strip(result.schematic), items: result.moved };
    }),
});
