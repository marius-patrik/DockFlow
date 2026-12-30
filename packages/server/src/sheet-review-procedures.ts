import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { addComment } from './add-comment';
import { addNote } from './add-note';
import { commentNavigation } from './comment-navigation';
import { convertNotesToComments } from './convert-notes-to-comments';
import { deleteComment } from './delete-comment';
import { deleteNote } from './delete-note';
import { editCommentMessage } from './edit-comment-message';
import { editNote } from './edit-note';
import { protectedProcedure } from './procedure';
import { replyComment } from './reply-comment';
import { reviewAccessibility } from './review-accessibility';
import { setChartAltText } from './set-chart-alt-text';
import { setCommentResolved } from './set-comment-resolved';
import { setReviewSettings } from './set-review-settings';
import { workbookStatistics } from './sheet-review-workbook-statistics';

/**
 * Review procedures (slice 22, .agents/notes/requirements/sheet-review.md), spread into
 * the sheet router; auto-project as MCP tools.
 */
const wb = { workbook: sheetWorkbookSchema };
const author = z.string().trim().min(1).max(255);
const text = z.string().trim().min(1).max(8192);
const ref = z.string().regex(/^[A-Za-z]{1,3}\d{1,7}$/);
const id = z.string().min(1).max(128);

export const sheetReviewProcedures = {
  addComment: protectedProcedure
    .input(z.object({ ...wb, sheetId: id, ref, author, text }))
    .mutation(({ input }) => addComment(input.workbook, input)),
  replyComment: protectedProcedure
    .input(z.object({ ...wb, id, author, text }))
    .mutation(({ input }) => replyComment(input.workbook, input)),
  editCommentMessage: protectedProcedure
    .input(z.object({ ...wb, id, messageId: id, text }))
    .mutation(({ input }) => editCommentMessage(input.workbook, input)),
  deleteComment: protectedProcedure
    .input(z.object({ ...wb, id }))
    .mutation(({ input }) => deleteComment(input.workbook, input)),
  setCommentResolved: protectedProcedure
    .input(z.object({ ...wb, id, resolved: z.boolean() }))
    .mutation(({ input }) => setCommentResolved(input.workbook, input)),
  addNote: protectedProcedure
    .input(z.object({ ...wb, sheetId: id, ref, author, text, visible: z.boolean().optional() }))
    .mutation(({ input }) => addNote(input.workbook, input)),
  editNote: protectedProcedure
    .input(
      z.object({
        ...wb,
        id,
        text: text.optional(),
        visible: z.boolean().optional(),
        width: z.number().min(40).max(2000).optional(),
        height: z.number().min(24).max(2000).optional(),
      }),
    )
    .mutation(({ input }) => editNote(input.workbook, input)),
  deleteNote: protectedProcedure
    .input(z.object({ ...wb, id }))
    .mutation(({ input }) => deleteNote(input.workbook, input)),
  convertNotesToComments: protectedProcedure
    .input(z.object({ ...wb, id: id.optional() }))
    .mutation(({ input }) => convertNotesToComments(input.workbook, input)),
  commentNavigation: protectedProcedure
    .input(z.object({ ...wb, currentId: id.optional(), direction: z.enum(['previous', 'next']) }))
    .mutation(({ input }) => commentNavigation(input.workbook, input)),
  workbookStatistics: protectedProcedure
    .input(z.object(wb))
    .mutation(({ input }) => workbookStatistics(input.workbook)),
  reviewAccessibility: protectedProcedure
    .input(z.object(wb))
    .mutation(({ input }) => reviewAccessibility(input.workbook)),
  setChartAltText: protectedProcedure
    .input(z.object({ ...wb, sheetId: id, chartId: id, altText: z.string().max(1024) }))
    .mutation(({ input }) => setChartAltText(input.workbook, input)),
  setReviewSettings: protectedProcedure
    .input(
      z.object({
        ...wb,
        showComments: z.boolean().optional(),
        showNotes: z.boolean().optional(),
        showIndicators: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => setReviewSettings(input.workbook, input)),
};
