import {
  applyLayoutDefToSlide,
  applyMaster,
  applyMasterBackgroundStyle,
  applyMasterTheme,
  deleteLayout,
  deleteMaster,
  deleteUnusedMasters,
  duplicateLayout,
  duplicateMaster,
  ensureMasters,
  insertLayout,
  insertMaster,
  insertPlaceholder,
  masterCatalogue,
  mastersSummary,
  movePlaceholder,
  propagateMaster,
  removePlaceholder,
  renameLayout,
  renameMaster,
  setLayoutGallery,
  setMasterPreserve,
  setPlaceholderPrompt,
  updateHandoutMaster,
  updateNotesMaster,
} from '@dockflow/plugin-slide/functions/slide-masters';
import { slideDeckSchema, slideThemeSchema } from '@dockflow/plugin-slide/functions/slide-model';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { exportDeckToPdf } from '../slide-pdf';

export const presentationsProceduresPart04 = {
  /** Masters operation (slice 22): master/layout/placeholder/theme ops. */
  masterOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'insertMaster',
            'duplicateMaster',
            'renameMaster',
            'deleteMaster',
            'preserveMaster',
            'deleteUnusedMasters',
            'applyMaster',
            'applyMasterAll',
            'propagateMaster',
            'insertLayout',
            'duplicateLayout',
            'renameLayout',
            'deleteLayout',
            'layoutGallery',
            'placeholderInsert',
            'placeholderRemove',
            'placeholderMove',
            'placeholderPrompt',
            'masterTheme',
            'backgroundStyle',
            'handoutMaster',
            'notesMaster',
            'applyLayout',
            'summary',
          ])
          .default('summary'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        masterId: z.string().max(64).default(''),
        layoutId: z.string().max(64).default(''),
        placeholderId: z.string().max(64).default(''),
        placeholderType: z
          .enum([
            'title',
            'body',
            'content',
            'text',
            'picture',
            'chart',
            'table',
            'smartart',
            'media',
            'onlineImage',
            'date',
            'footer',
            'slideNumber',
          ])
          .default('content'),
        name: z.string().max(100).default(''),
        prompt: z.string().max(300).default(''),
        flag: z.boolean().default(true),
        style: z.number().int().min(1).max(12).default(1),
        x: z.number().min(-20).max(40).default(0),
        y: z.number().min(-20).max(40).default(0),
        w: z.number().min(0.05).max(40).default(4),
        h: z.number().min(0.02).max(40).default(1),
        theme: slideThemeSchema.optional(),
        slidesPerPage: z
          .union([
            z.literal(1),
            z.literal(2),
            z.literal(3),
            z.literal(4),
            z.literal(6),
            z.literal(9),
          ])
          .default(6),
      }),
    )
    .mutation(({ input }) => {
      let deck = ensureMasters(input.deck);
      const masterId = input.masterId || deck.activeMasterId;
      const master = deck.masters.find((m) => m.id === masterId) ?? deck.masters[0]!;
      const layoutId = input.layoutId || master.layouts[0]?.id || '';
      const i = Math.min(input.slideIndex, deck.slides.length - 1);
      switch (input.op) {
        case 'insertMaster':
          deck = insertMaster(deck, input.name || 'Slide master');
          break;
        case 'duplicateMaster':
          deck = duplicateMaster(deck, master.id);
          break;
        case 'renameMaster':
          deck = renameMaster(deck, master.id, input.name);
          break;
        case 'deleteMaster':
          deck = deleteMaster(deck, master.id);
          break;
        case 'preserveMaster':
          deck = setMasterPreserve(deck, master.id, input.flag);
          break;
        case 'deleteUnusedMasters':
          deck = deleteUnusedMasters(deck);
          break;
        case 'applyMaster':
          deck = applyMaster(deck, master.id, [deck.slides[i]!.id]);
          break;
        case 'applyMasterAll':
          deck = applyMaster(deck, master.id, null);
          break;
        case 'propagateMaster':
          deck = propagateMaster(deck, master.id);
          break;
        case 'insertLayout':
          deck = insertLayout(deck, master.id, input.name || 'Custom layout', layoutId);
          break;
        case 'duplicateLayout':
          deck = duplicateLayout(deck, master.id, layoutId);
          break;
        case 'renameLayout':
          deck = renameLayout(deck, master.id, layoutId, input.name);
          break;
        case 'deleteLayout':
          deck = deleteLayout(deck, master.id, layoutId);
          break;
        case 'layoutGallery':
          deck = setLayoutGallery(deck, master.id, layoutId, input.flag);
          break;
        case 'placeholderInsert':
          deck = insertPlaceholder(deck, master.id, layoutId, input.placeholderType);
          break;
        case 'placeholderRemove':
          deck = removePlaceholder(deck, master.id, layoutId, input.placeholderId);
          break;
        case 'placeholderMove':
          deck = movePlaceholder(deck, master.id, layoutId, input.placeholderId, {
            x: input.x,
            y: input.y,
            w: input.w,
            h: input.h,
          });
          break;
        case 'placeholderPrompt':
          deck = setPlaceholderPrompt(deck, master.id, layoutId, input.placeholderId, input.prompt);
          break;
        case 'masterTheme':
          if (input.theme) deck = applyMasterTheme(deck, master.id, input.theme);
          break;
        case 'backgroundStyle':
          deck = applyMasterBackgroundStyle(deck, master.id, input.style);
          break;
        case 'handoutMaster':
          deck = updateHandoutMaster(deck, { slidesPerPage: input.slidesPerPage });
          break;
        case 'notesMaster':
          deck = updateNotesMaster(deck, {
            theme: master.theme,
            backgroundFill: master.backgroundFill,
          });
          break;
        case 'applyLayout':
          deck = applyLayoutDefToSlide(deck, i, master.id, layoutId);
          break;
        default:
          break;
      }
      return { deck, summary: mastersSummary(deck), catalogue: masterCatalogue() };
    }),
  exportPdf: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .mutation(async ({ input }) => {
      const bytes = await exportDeckToPdf(input.deck);
      return {
        filename: `${input.deck.title.replace(/[^\w -]+/g, '').trim() || 'presentation'}.pdf`,
        dataBase64: bytes.toString('base64'),
        bytes: bytes.length,
      };
    }),
};
