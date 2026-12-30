/** presentations router procedures, part 1 of 4 — merged by ../presentations.ts. */

import { presentations } from '@dockflow/client/db/schema';
import { changeCase } from '@dockflow/client/lib/change-case';
import { cleanSlideDeck } from '@dockflow/client/lib/clean-slide-deck';
import { clearFormatting } from '@dockflow/client/lib/clear-formatting';
import { clipboardPreview } from '@dockflow/client/lib/clipboard-preview';
import { convertParagraphsToSmartArt } from '@dockflow/client/lib/convert-paragraphs-to-smart-art';
import { createDeckFromTemplate } from '@dockflow/client/lib/create-deck-from-template';
import { deckFonts } from '@dockflow/client/lib/deck-fonts';
import { inspectSlideDeck } from '@dockflow/client/lib/inspect-slide-deck';
import { missingFonts } from '@dockflow/client/lib/missing-fonts';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { paragraphLines } from '@dockflow/client/lib/paragraph-lines';
import { parseClipboardPayload } from '@dockflow/client/lib/parse-clipboard-payload';
import { pastePayload } from '@dockflow/client/lib/paste-payload';
import { searchSlideTemplates } from '@dockflow/client/lib/search-slide-templates';
import { shiftListLevels } from '@dockflow/client/lib/shift-list-levels';
import { PASTE_MODES, slideClipboardPayloadSchema } from '@dockflow/client/lib/slide-clipboard';
import { slideDeckInfo } from '@dockflow/client/lib/slide-deck-info';
import { FONT_CATALOGUE, FONT_SIZES } from '@dockflow/client/lib/slide-font';
import {
  type SlideDeck,
  slideDeckSchema,
  slideShapeSchema,
} from '@dockflow/client/lib/slide-model';
import {
  BULLET_GALLERY,
  LINE_SPACING_PRESETS,
  NUMBER_STYLES,
} from '@dockflow/client/lib/slide-paragraph';
import { slideStatistics } from '@dockflow/client/lib/slide-statistics';
import { smartArtConversionPreview } from '@dockflow/client/lib/smart-art-conversion-preview';
import { sortRecentPresentations } from '@dockflow/client/lib/sort-recent-presentations';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { accountLocaleFor } from '../account-locale';
import { assertWriteBaseCurrent } from '../assert-write-base-current';
import { decodeBase64WithCap } from '../decode-base64-with-cap';
import { decodeKeysetCursor } from '../decode-keyset-cursor';
import { syncNodeIdentity, trashedNodeSourceIds, trashNodeIdentity } from '../nodes-writer';
import { presentationsKeysetPage } from '../presentations-keyset-page';
import { protectedProcedure, requireDb } from '../procedure';
import { exportDeckToPdf } from '../slide-pdf';
import { exportDeckToPptx, importPptxToDeck } from '../slide-pptx';
import { MAX_PPTX_BYTES, nameInput, toClient } from './shared';

export const presentationsProceduresPart01 = {
  list: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (updated_at, id) desc (database.md
      // §22): no OFFSET, so concurrent saves cannot shift a page.
      // Rows carry their full deck JSON, so the page cap is 100.
      const limit = input?.limit ?? 50;
      const cursor = input?.cursor ? decodeKeysetCursor(input.cursor) : null;
      const cursorId = cursor ? Number(cursor.id) : null;
      if (cursor && (!Number.isInteger(cursorId) || (cursorId as number) < 1)) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(presentations)
        .where(
          and(
            eq(presentations.userId, ctx.session.user.id),
            cursor
              ? or(
                  lt(presentations.updatedAt, new Date(cursor.createdAt)),
                  and(
                    eq(presentations.updatedAt, new Date(cursor.createdAt)),
                    lt(presentations.id, cursorId as number),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(presentations.updatedAt), desc(presentations.id))
        .limit(limit + 1);
      const trashed = await trashedNodeSourceIds(db, {
        ownerId: ctx.session.user.id,
        kind: 'slide',
        sourceIds: rows.map((row) => row.id),
      });
      const page = presentationsKeysetPage(rows, limit, trashed);
      return {
        items: sortRecentPresentations(
          page.items.map((r) => {
            const deck = slideDeckSchema.parse(r.deck);
            const info = slideDeckInfo(deck);
            return {
              id: r.id,
              name: r.name,
              createdAt: r.createdAt.toISOString(),
              updatedAt: r.updatedAt.toISOString(),
              pinned: deck.pinned,
              final: deck.final,
              slideCount: info.slideCount,
              sizeBytes: info.sizeBytes,
            };
          }),
        ),
        nextCursor: page.nextCursor,
      };
    }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'slide',
        sourceId: row.id,
        name: row.name,
      });
      return toClient(row);
    }),
  create: protectedProcedure
    .input(z.object({ name: nameInput, deck: slideDeckSchema }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: input.name, deck: input.deck })
        .returning();
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'slide',
        sourceId: row!.id,
        name: row!.name,
      });
      return toClient(row!);
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: nameInput.optional(),
        deck: slideDeckSchema.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      if (input.baseUpdatedAt) {
        const [current] = await db
          .select({ updatedAt: presentations.updatedAt })
          .from(presentations)
          .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
          .limit(1);
        assertWriteBaseCurrent(input.baseUpdatedAt, current?.updatedAt);
      }
      if (input.deck !== undefined) {
        const [existing] = await db
          .select({ deck: presentations.deck })
          .from(presentations)
          .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
          .limit(1);
        if (!existing)
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
        const existingDeck = slideDeckSchema.parse(existing.deck);
        // Mark-as-final is read-only: only unmarking (final -> false with no
        // other content change is not required; unmark then edit) passes.
        if (existingDeck.final && input.deck.final)
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Presentation is marked as final; unmark it to edit',
          });
      }
      const [row] = await db
        .update(presentations)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.deck !== undefined ? { deck: input.deck } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      return toClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select({ id: presentations.id, name: presentations.name })
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      }
      // Delete = trash (database.md §11); purge hard-deletes.
      await trashNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'slide',
        sourceId: row.id,
        name: row.name,
      });
      return { deleted: true, trashed: true };
    }),
  templates: protectedProcedure
    .input(z.object({ query: z.string().max(200).default('') }).prefault({}))
    .query(({ input }) =>
      searchSlideTemplates(input.query).map(({ slides, ...rest }) => ({
        ...rest,
        slideCount: slides.length,
      })),
    ),
  createFromTemplate: protectedProcedure
    .input(z.object({ templateId: z.string().max(100), save: z.boolean().default(true) }))
    .mutation(async ({ ctx, input }) => {
      let deck: SlideDeck;
      try {
        deck = createDeckFromTemplate(input.templateId);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Unknown template',
        });
      }
      if (!input.save) return { deck, presentation: null };
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: deck.title, deck })
        .returning();
      return { deck, presentation: toClient(row!) };
    }),
  duplicate: protectedProcedure
    .input(
      z.object({
        id: z.number().int().optional(),
        deck: slideDeckSchema.optional(),
        name: nameInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      let deck = input.deck;
      let name = input.name;
      if (!deck) {
        if (input.id === undefined)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'id or deck required' });
        const [row] = await db
          .select()
          .from(presentations)
          .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
          .limit(1);
        if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
        deck = slideDeckSchema.parse(row.deck);
        name ??= `${row.name} copy`;
      }
      name ??= `${deck.title} copy`;
      const copy = { ...deck, title: name };
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name, deck: copy })
        .returning();
      return toClient(row!);
    }),
  statistics: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .query(({ input }) => slideStatistics(input.deck)),
  exportPptx: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .mutation(async ({ ctx, input }) => {
      const bytes = await exportDeckToPptx(input.deck, await accountLocaleFor(ctx.session.user.id));
      return {
        filename: `${input.deck.title.replace(/[^\w -]+/g, '').trim() || 'presentation'}.pptx`,
        dataBase64: bytes.toString('base64'),
        bytes: bytes.length,
      };
    }),
  importPptx: protectedProcedure
    .input(
      z.object({
        filename: z.string().max(300),
        dataBase64: z.string().max(Math.ceil(MAX_PPTX_BYTES * 1.4)),
        save: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const bytes = decodeBase64WithCap(input.dataBase64, MAX_PPTX_BYTES);
      let deck: SlideDeck;
      try {
        deck = await importPptxToDeck(bytes, input.filename);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Could not parse .pptx',
        });
      }
      if (!input.save) return { deck, presentation: null };
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: deck.title, deck })
        .returning();
      return { deck, presentation: toClient(row!) };
    }),
  info: protectedProcedure
    .input(z.object({ id: z.number().int().optional(), deck: slideDeckSchema.optional() }))
    .query(async ({ ctx, input }) => {
      if (input.deck) return { ...slideDeckInfo(input.deck), createdAt: null, updatedAt: null };
      if (input.id === undefined)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'id or deck required' });
      const db = requireDb();
      const [row] = await db
        .select()
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      return {
        ...slideDeckInfo(slideDeckSchema.parse(row.deck)),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    }),
  inspect: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .query(({ input }) => inspectSlideDeck(input.deck)),
  clean: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        kind: z.enum([
          'notes',
          'hidden-slide',
          'hidden-shape',
          'off-slide',
          'hyperlink',
          'missing-alt-text',
          'embedded-image',
          'property',
        ]),
      }),
    )
    .mutation(({ input }) => {
      const deck = cleanSlideDeck(input.deck, input.kind);
      return { deck, findings: inspectSlideDeck(deck) };
    }),
  setPinned: protectedProcedure
    .input(z.object({ id: z.number().int(), pinned: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [existing] = await db
        .select()
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!existing) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      const deck = { ...slideDeckSchema.parse(existing.deck), pinned: input.pinned };
      // Pinning is list metadata: keep updatedAt so recency order is honest.
      const [row] = await db
        .update(presentations)
        .set({ deck, updatedAt: existing.updatedAt })
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .returning();
      return toClient(row!);
    }),
  clearRecent: protectedProcedure.mutation(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(presentations)
      .where(eq(presentations.userId, ctx.session.user.id));
    const unpinned = rows.filter((r) => !slideDeckSchema.parse(r.deck).pinned);
    // Clearing recents trashes the decks (database.md §11) instead of
    // hard-deleting them; pinned decks stay live.
    for (const row of unpinned) {
      await trashNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'slide',
        sourceId: row.id,
        name: row.name,
      });
    }
    return { removed: unpinned.length, keptPinned: rows.length - unpinned.length };
  }),
  rename: protectedProcedure
    .input(z.object({ id: z.number().int(), name: nameInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [existing] = await db
        .select()
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!existing) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      const deck = { ...slideDeckSchema.parse(existing.deck), title: input.name };
      const [row] = await db
        .update(presentations)
        .set({ name: input.name, deck, updatedAt: new Date() })
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .returning();
      return toClient(row!);
    }),
  saveAs: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        name: nameInput,
        format: z.enum(['dockflow', 'pptx', 'pdf']).default('dockflow'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const deck = { ...input.deck, title: input.name };
      const safe = input.name.replace(/[^\w -]+/g, '').trim() || 'presentation';
      if (input.format === 'pptx') {
        const bytes = await exportDeckToPptx(deck, await accountLocaleFor(ctx.session.user.id));
        return {
          format: input.format,
          filename: `${safe}.pptx`,
          dataBase64: bytes.toString('base64'),
          bytes: bytes.length,
          presentation: null,
        };
      }
      if (input.format === 'pdf') {
        const bytes = await exportDeckToPdf(deck);
        return {
          format: input.format,
          filename: `${safe}.pdf`,
          dataBase64: bytes.toString('base64'),
          bytes: bytes.length,
          presentation: null,
        };
      }
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: input.name, deck })
        .returning();
      return {
        format: input.format,
        filename: input.name,
        dataBase64: null,
        bytes: 0,
        presentation: toClient(row!),
      };
    }),
  /** Validate a clipboard payload string (slice 5). */
  clipboardProbe: protectedProcedure
    .input(z.object({ text: z.string().max(20_000_000) }))
    .query(({ input }) => {
      const payload = parseClipboardPayload(input.text);
      return payload
        ? { valid: true, kind: payload.kind, preview: clipboardPreview(payload) }
        : { valid: false, kind: null, preview: null };
    }),
  /** Paste Special server-side: apply a payload to a deck (slice 5). */
  paste: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideIndex: z.number().int().min(0).default(0),
        payload: slideClipboardPayloadSchema,
        mode: z.enum(PASTE_MODES as [string, ...string[]]).default('keep-source'),
      }),
    )
    .mutation(({ input }) =>
      pastePayload(
        input.deck,
        input.slideIndex,
        input.payload,
        input.mode as (typeof PASTE_MODES)[number],
      ),
    ),
  /** Font catalogue + size ladder (slice 6, §2.3). */
  fontCatalogue: protectedProcedure.query(() => ({
    fonts: [...FONT_CATALOGUE],
    sizes: [...FONT_SIZES],
  })),
  /** Deck fonts + missing-font substitution report (slice 6). */
  missingFonts: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .query(({ input }) => ({ fonts: deckFonts(input.deck), missing: missingFonts(input.deck) })),
  /** Apply a character-format patch to one shape, server-side (slice 6). */
  applyCharacterFormat: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        patch: slideShapeSchema.partial(),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId ? { ...shape, ...input.patch, id: shape.id } : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  changeCase: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        mode: z.enum(['sentence', 'lower', 'upper', 'capitalize', 'toggle']),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId
                    ? { ...shape, text: changeCase(shape.text, input.mode) }
                    : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  clearFormatting: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId ? clearFormatting(shape, input.deck.theme) : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  /** Bullet gallery, numbering styles, spacing presets (slice 7, §2.4). */
  paragraphCatalogue: protectedProcedure.query(() => ({
    bullets: BULLET_GALLERY.map((b) => ({ ...b })),
    numberStyles: NUMBER_STYLES,
    lineSpacingPresets: LINE_SPACING_PRESETS.map((p) => ({ ...p })),
    smartArtGroupings: ['grouped', 'flat', 'topOnly'] as const,
  })),
  /** Computed list markers + levels for one shape (slice 7). */
  listMarkers: protectedProcedure
    .input(z.object({ shape: slideShapeSchema }))
    .query(({ input }) => ({ lines: paragraphLines(input.shape) })),
  /** Apply a paragraph-format patch to one shape, server-side (slice 7). */
  applyParagraphFormat: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        patch: slideShapeSchema.partial(),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId ? { ...shape, ...input.patch, id: shape.id } : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  /** Promote/demote list lines server-side (slice 7). */
  setListLevel: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        lineIndexes: z.array(z.number().int().min(0)).max(500),
        delta: z.union([z.literal(1), z.literal(-1)]),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId
                    ? {
                        ...shape,
                        listLevels: shiftListLevels(shape, input.lineIndexes, input.delta),
                      }
                    : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  /** Convert to SmartArt (§2.4): paragraphs become nodes in place,
   * server-side; preview reports grouping/overflow before applying. */
  convertToSmartArt: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        layoutId: z.string().max(64).default(''),
        grouping: z.enum(['grouped', 'flat', 'topOnly']).default('grouped'),
        maxItems: z.number().int().min(1).max(12).default(12),
        previewOnly: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const slide = input.deck.slides.find((s) => s.id === input.slideId);
      const shape = slide?.shapes.find((s) => s.id === input.shapeId);
      const options = omitUndefined({
        layoutId: input.layoutId || undefined,
        grouping: input.grouping,
        maxItems: input.maxItems,
      });
      const preview = shape ? smartArtConversionPreview(shape, options) : null;
      const patch = shape ? convertParagraphsToSmartArt(shape, options) : null;
      if (!shape || !preview || !patch) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Shape has no paragraphs to convert to SmartArt',
        });
      }
      return {
        preview,
        deck: input.previewOnly
          ? input.deck
          : {
              ...input.deck,
              slides: input.deck.slides.map((s) =>
                s.id === input.slideId
                  ? {
                      ...s,
                      shapes: s.shapes.map((sh) =>
                        sh.id === input.shapeId ? { ...sh, ...patch, id: sh.id } : sh,
                      ),
                    }
                  : s,
              ),
            },
      };
    }),
};
