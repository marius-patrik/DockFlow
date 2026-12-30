/**
 * KiCad project-home procedures (slice 41): recent projects, grouped
 * project tree, templates gallery, user-templates directory scan and
 * title-block / page-settings edits over the shared pure engine.
 * Spread into the kicad router as `kicad.projectHome.*`, auto-MCP.
 */

import { applyTitleBlockEdit } from '@dockflow/client/lib/kicad/apply-title-block-edit';
import { normalizeRecentProjects } from '@dockflow/client/lib/kicad/normalize-recent-projects';
import { projectHomeSummary } from '@dockflow/client/lib/kicad/project-home-summary';
import { projectTreeGroups } from '@dockflow/client/lib/kicad/project-tree-groups';
import { recentProjectSummary } from '@dockflow/client/lib/kicad/recent-project-summary';
import { scanUserTemplates } from '@dockflow/client/lib/kicad/scan-user-templates';
import { normalizePageSetup } from '@dockflow/client/lib/kicad/schematic-graphics';
import { searchRecentProjects } from '@dockflow/client/lib/kicad/search-recent-projects';
import { templateGallery } from '@dockflow/client/lib/kicad/template-gallery';
import { titleBlockDiff } from '@dockflow/client/lib/kicad/title-block-diff';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const recentInput = z
  .array(
    z.object({
      path: z.string().max(2000),
      name: z.string().max(200).default(''),
      pinned: z.boolean().default(false),
      missing: z.boolean().default(false),
      openedAt: z.number().default(0),
    }),
  )
  .max(200)
  .default([]);

const pageSetupInput = z
  .object({
    paper: z.string().max(20).default('A4'),
    portrait: z.boolean().default(false),
    marginsMm: z.number().min(0).max(50).default(10),
    titleBlock: z
      .object({
        title: z.string().max(200).default(''),
        date: z.string().max(50).default(''),
        revision: z.string().max(50).default(''),
        company: z.string().max(200).default(''),
        comments: z.array(z.string().max(200)).max(9).default([]),
      })
      .default({ title: '', date: '', revision: '', company: '', comments: [] }),
  })
  .default({
    paper: 'A4',
    portrait: false,
    marginsMm: 10,
    titleBlock: { title: '', date: '', revision: '', company: '', comments: [] },
  });

const templateInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  category: z.enum(['General', 'Arduino shields', 'Raspberry Pi HATs', 'Eurocard', 'Fab presets']),
  description: z.string().max(2000).default(''),
  board: z.object({
    widthMm: z.number().positive().max(10000),
    heightMm: z.number().positive().max(10000),
    thicknessMm: z.number().positive().max(100),
    copperLayers: z.union([z.literal(2), z.literal(4)]),
    clearanceMm: z.number().min(0).max(100),
    trackWidthMm: z.number().min(0).max(100),
    viaSizeMm: z.number().min(0).max(100),
    viaDrillMm: z.number().min(0).max(100),
  }),
  variables: z.record(z.string().max(100), z.string().max(500)).default({}),
  readme: z.string().max(10000).default(''),
});

export const kicadProjectHomeRouter = t.router({
  recent: protectedProcedure
    .input(
      z.object({
        list: recentInput,
        query: z.string().max(200).default(''),
        existingPaths: z.array(z.string().max(2000)).max(1000).optional(),
      }),
    )
    .query(({ input }) => {
      const list = normalizeRecentProjects(input.list, input.existingPaths);
      return {
        list: searchRecentProjects(list, input.query),
        summary: recentProjectSummary(list),
      };
    }),
  tree: protectedProcedure
    .input(z.object({ paths: z.array(z.string().max(500)).max(10000) }))
    .query(({ input }) => ({
      groups: projectTreeGroups(input.paths),
      summary: projectHomeSummary(input.paths),
    })),
  gallery: protectedProcedure
    .input(
      z.object({
        query: z.string().max(200).default(''),
        category: z.string().max(100).default(''),
        userTemplates: z.array(templateInput).max(200).default([]),
      }),
    )
    .query(({ input }) =>
      templateGallery(
        omitUndefined({
          query: input.query,
          category: input.category || undefined,
          userTemplates: input.userTemplates,
        }),
      ),
    ),
  scanUserTemplates: protectedProcedure
    .input(
      z.object({
        files: z
          .array(z.object({ path: z.string().max(500), text: z.string().max(2_000_000) }))
          .max(5000),
      }),
    )
    .mutation(({ input }) => scanUserTemplates(input.files)),
  titleBlock: protectedProcedure
    .input(
      z.object({
        schematic: pageSetupInput,
        board: pageSetupInput,
        edit: z.object({
          paper: z.string().max(20).optional(),
          portrait: z.boolean().optional(),
          marginsMm: z.number().min(0).max(50).optional(),
          titleBlock: z
            .object({
              title: z.string().max(200).optional(),
              date: z.string().max(50).optional(),
              revision: z.string().max(50).optional(),
              company: z.string().max(200).optional(),
              comments: z.array(z.string().max(200)).max(9).optional(),
            })
            .optional(),
        }),
      }),
    )
    .mutation(({ input }) => {
      const schematicBefore = normalizePageSetup(input.schematic);
      const boardBefore = normalizePageSetup(input.board);
      const edit = omitUndefined({
        ...input.edit,
        titleBlock: input.edit.titleBlock && omitUndefined(input.edit.titleBlock),
      });
      const schematic = applyTitleBlockEdit(schematicBefore, edit);
      const board = applyTitleBlockEdit(boardBefore, edit);
      return {
        schematic,
        board,
        schematicChanged: titleBlockDiff(schematicBefore, schematic),
        boardChanged: titleBlockDiff(boardBefore, board),
      };
    }),
});
