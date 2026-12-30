/** Image router procedures, part 7 of 11 — merged by ../image.ts. */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  acquireLock,
  activePresence,
  addComment,
  addGuestComment,
  addShareLink,
  addVersionEntry,
  commentSummary,
  contentChecksum,
  deliverMentionNotifications,
  effectiveRole,
  flushOfflineQueue,
  inviteExpired,
  lockStatus,
  markMentionNotificationsRead,
  mentionInbox,
  queueOfflineOp,
  redeemableLink,
  releaseLock,
  replyAsGuest,
  replyToComment,
  rolePermissions,
  setCommentResolved,
  setInviteStatus,
  syncStatus,
  upsertInvite,
  upsertPresence,
} from '@dockflow/plugin-image/functions/image-collaboration';
import {
  BUILTIN_WORKSPACES,
  convertUnit,
  exportShortcutSet,
  HOME_TUTORIALS,
  homeRecent,
  importShortcutSet,
  normalizePreferences,
  preferenceDiffs,
  resetPreferences,
  rulerTicks,
  shortcutConflicts,
  simulateColourVision,
} from '@dockflow/plugin-image/functions/image-workspace';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  deleteVersionSnapshot,
  generateShareToken,
  hashShareToken,
  listCollaborationStates,
  loadCollaborationState,
  loadVersionSnapshot,
  saveCollaborationState,
  saveVersionSnapshot,
} from '../image-collaboration';
import type { ImageDocument } from '../image-core';
import { loadWorkspaceState, performanceReadout, saveWorkspaceState } from '../image-workspace';
import { protectedProcedure, publicProcedure } from '../procedure';
import { requireTupleCursor } from '../require-keyset-cursor';
import { sortedKeysetPage } from '../sorted-keyset-page';
import {
  collabFor,
  dirFor,
  idInput,
  load,
  mutate,
  publicCollaborationState,
  readDocFile,
  requireSharePermission,
} from './shared';

export const imageProceduresPart07 = {
  saveShortcutSet: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(80),
        bindings: z.record(z.string().max(80), z.string().max(40)),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      const saved = await saveWorkspaceState(ctx.session.user.id, {
        ...state,
        shortcutSet: input,
      });
      return { state: saved, conflicts: shortcutConflicts(saved.shortcutSet.bindings) };
    }),
  exportShortcutSet: protectedProcedure.mutation(async ({ ctx }) => {
    const state = await loadWorkspaceState(ctx.session.user.id);
    const { kys, summary } = exportShortcutSet(state.shortcutSet);
    return {
      name: `${state.shortcutSet.name.replace(/[^\w-]+/g, '_')}.kys`,
      kys,
      summary,
      conflicts: shortcutConflicts(state.shortcutSet.bindings),
    };
  }),
  importShortcutSet: protectedProcedure
    .input(z.object({ content: z.string().max(1024 * 1024) }))
    .mutation(async ({ ctx, input }) => {
      let shortcutSet: ReturnType<typeof importShortcutSet>;
      try {
        shortcutSet = importShortcutSet(input.content);
      } catch {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a shortcut set file' });
      }
      const state = await loadWorkspaceState(ctx.session.user.id);
      const saved = await saveWorkspaceState(ctx.session.user.id, { ...state, shortcutSet });
      return { state: saved, conflicts: shortcutConflicts(saved.shortcutSet.bindings) };
    }),
  preferences: protectedProcedure.query(async ({ ctx }) => {
    const state = await loadWorkspaceState(ctx.session.user.id);
    return { preferences: state.preferences, diffs: preferenceDiffs(state.preferences) };
  }),
  savePreferences: protectedProcedure
    .input(z.object({ preferences: z.unknown() }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      const merged = normalizePreferences({
        ...state.preferences,
        ...(input.preferences as Record<string, unknown>),
      });
      const saved = await saveWorkspaceState(ctx.session.user.id, {
        ...state,
        preferences: merged,
      });
      return { preferences: saved.preferences, diffs: preferenceDiffs(saved.preferences) };
    }),
  resetPreferences: protectedProcedure
    .input(z.object({ category: z.string().max(40).optional() }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      const saved = await saveWorkspaceState(ctx.session.user.id, {
        ...state,
        preferences: resetPreferences(state.preferences, input.category),
      });
      return { preferences: saved.preferences, diffs: preferenceDiffs(saved.preferences) };
    }),
  performanceReadout: protectedProcedure
    .input(z.object({ id: z.string().optional() }))
    .query(async ({ ctx, input }) => {
      const doc = input.id ? await load(ctx.session.user.id, input.id) : null;
      return performanceReadout(
        ctx.session.user.id,
        doc ? { width: doc.width, height: doc.height, layerCount: doc.layers.length } : null,
      );
    }),
  homeScreen: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }))
    .query(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      let docs: {
        id: string;
        name: string;
        width: number;
        height: number;
        updatedAt: string;
        layerCount: number;
      }[] = [];
      try {
        const files = await readdir(dirFor(ctx.session.user.id));
        docs = await Promise.all(
          files
            .filter(
              (f) => f.endsWith('.json') && !f.endsWith('.history.json') && !f.startsWith('_'),
            )
            .map(async (f) => {
              const doc = JSON.parse(
                await readFile(join(dirFor(ctx.session.user.id), f), 'utf8'),
              ) as ImageDocument;
              return {
                id: doc.id,
                name: doc.name,
                width: doc.width,
                height: doc.height,
                updatedAt: doc.updatedAt,
                layerCount: doc.layers.length,
              };
            }),
        );
      } catch (error) {
        ignoreCaughtError(
          'home screen in image',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        docs = [];
      }
      return {
        recent: homeRecent(
          docs,
          Number(state.preferences.workspace?.recentFileListCount ?? 20),
          input.query ?? '',
        ),
        tutorials: HOME_TUTORIALS,
        workspaces: BUILTIN_WORKSPACES.map((w) => ({ id: w.id, name: w.name })),
      };
    }),
  convertUnits: protectedProcedure
    .input(
      z.object({
        value: z.number(),
        from: z.enum(['pixels', 'inches', 'cm', 'mm', 'points', 'picas', 'percent']),
        to: z.enum(['pixels', 'inches', 'cm', 'mm', 'points', 'picas', 'percent']),
        resolutionPpi: z.number().min(1).max(2400).optional(),
        documentPx: z.number().min(1).max(100000).optional(),
      }),
    )
    .query(({ input }) => ({
      value: convertUnit(input.value, input.from, input.to, input.resolutionPpi, input.documentPx),
    })),
  rulerTicks: protectedProcedure
    .input(
      z.object({
        lengthPx: z.number().min(1).max(100000),
        unit: z.enum(['pixels', 'inches', 'cm', 'mm', 'points', 'picas', 'percent']),
        resolutionPpi: z.number().min(1).max(2400).optional(),
      }),
    )
    .query(({ input }) => ({ ticks: rulerTicks(input.lengthPx, input.unit, input.resolutionPpi) })),
  simulateColourVision: protectedProcedure
    .input(
      z.object({
        r: z.number().int().min(0).max(255),
        g: z.number().int().min(0).max(255),
        b: z.number().int().min(0).max(255),
        vision: z.enum(['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia']),
      }),
    )
    .query(({ input }) => simulateColourVision(input, input.vision)),
  // --- Slice 13: collaboration, cloud & sharing (§24) ---
  collaborationState: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { access, state } = await collabFor(ctx.session.user, input.id);
    return {
      state: publicCollaborationState(state),
      role: access.role,
      permissions: rolePermissions(access.role),
      comments: commentSummary(state),
      mentions: mentionInbox(state, {
        id: ctx.session.user.id,
        email: ctx.session.user.email,
      }),
      presence: activePresence(state),
      lock: lockStatus(state),
      sync: syncStatus({
        localUpdatedAt: access.doc.updatedAt,
        cloudUpdatedAt: state.updatedAt,
        lastSyncedAt: state.sync.lastSyncedAt,
        queuedOps: state.sync.queuedOps.length,
        offline: state.sync.offline,
      }),
    };
  }),
  inviteToEdit: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        email: z.string().min(3).max(200),
        role: z.enum(['viewer', 'commenter', 'editor']),
        expiresDays: z.number().int().min(1).max(365).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      requireSharePermission(access.role);
      try {
        const next = upsertInvite(state, {
          id: crypto.randomUUID(),
          email: input.email,
          role: input.role,
          expiresDays: input.expiresDays,
        });
        return publicCollaborationState(await saveCollaborationState(next));
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  respondToInvite: protectedProcedure
    .input(z.object({ id: z.string(), accept: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadCollaborationState(input.id);
      const email = ctx.session.user.email?.toLowerCase();
      const invite = state?.invites.find((i) => i.email === email && i.status === 'pending');
      if (!state || !invite || inviteExpired(invite)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'No pending invite for your account' });
      }
      const next = setInviteStatus(state, invite.id, input.accept ? 'accepted' : 'declined', {
        id: ctx.session.user.id,
        name: ctx.session.user.name,
      });
      const saved = await saveCollaborationState(next);
      return {
        state: publicCollaborationState(saved),
        role: effectiveRole(saved, { id: ctx.session.user.id, email }),
      };
    }),
  revokeInvite: protectedProcedure
    .input(z.object({ id: z.string(), inviteId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      requireSharePermission(access.role);
      return publicCollaborationState(
        await saveCollaborationState(setInviteStatus(state, input.inviteId, 'revoked', null)),
      );
    }),
  createShareLink: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        role: z.enum(['viewer', 'commenter']),
        label: z.string().max(100).optional(),
        allowGuestComment: z.boolean().optional(),
        expiresDays: z.number().int().min(1).max(365).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      requireSharePermission(access.role);
      const { token, tokenHash } = generateShareToken();
      const linkId = crypto.randomUUID();
      const saved = await saveCollaborationState(
        addShareLink(state, {
          id: linkId,
          tokenHash,
          role: input.role,
          label: input.label,
          allowGuestComment: input.allowGuestComment,
          expiresDays: input.expiresDays,
        }),
      );
      // The bearer token is returned exactly once; only its hash is stored.
      return { token, link: publicCollaborationState(saved).links.find((l) => l.id === linkId) };
    }),
  revokeShareLink: protectedProcedure
    .input(z.object({ id: z.string(), linkId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      requireSharePermission(access.role);
      const next = {
        ...state,
        links: state.links.map((l) =>
          l.id === input.linkId ? { ...l, revokedAt: new Date().toISOString() } : l,
        ),
      };
      return publicCollaborationState(await saveCollaborationState(next));
    }),
  redeemShareLink: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        token: z.string().min(10).max(200),
        displayName: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadCollaborationState(input.id);
      const link = state ? redeemableLink(state, hashShareToken(input.token)) : null;
      if (!state || !link) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Share link is invalid, expired or revoked',
        });
      }
      const user = ctx.session.user;
      if (user.id === state.ownerId) return { role: 'owner' as const, documentId: input.id };
      const role = link.role === 'commenter' || link.allowGuestComment ? 'commenter' : 'viewer';
      let next = upsertInvite(state, {
        id: crypto.randomUUID(),
        email: user.email,
        role,
      });
      const invite = next.invites.find((i) => i.email === user.email.toLowerCase())!;
      next = setInviteStatus(next, invite.id, 'accepted', {
        id: user.id,
        name: input.displayName ?? user.name,
      });
      next = {
        ...next,
        links: next.links.map((l) =>
          l.id === link.id ? { ...l, redeemCount: l.redeemCount + 1 } : l,
        ),
      };
      await saveCollaborationState(next);
      return { role, documentId: input.id };
    }),
  // Guest commenting (row 64): unauthenticated, but only through a
  // share link the owner explicitly enabled allowGuestComment on.
  // Every failure is the same NOT_FOUND as redeemShareLink so the
  // endpoint does not oracle which links exist or allow guests.
  guestAddComment: publicProcedure
    .input(
      z.object({
        id: z.string(),
        token: z.string().min(1).max(200),
        guestName: z.string().trim().min(1).max(100),
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        layerId: z.string().nullable().optional(),
        body: z.string().min(1).max(4000),
      }),
    )
    .mutation(async ({ input }) => {
      const state = await loadCollaborationState(input.id);
      if (!state) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Share link is invalid, expired or revoked',
        });
      }
      try {
        const saved = await saveCollaborationState(
          addGuestComment(state, {
            tokenHash: hashShareToken(input.token),
            id: crypto.randomUUID(),
            guestName: input.guestName,
            x: input.x,
            y: input.y,
            layerId: input.layerId ?? null,
            body: input.body,
          }),
        );
        return {
          comment: saved.comments[saved.comments.length - 1],
          summary: commentSummary(saved),
        };
      } catch {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Share link is invalid, expired or revoked',
        });
      }
    }),
  guestReplyComment: publicProcedure
    .input(
      z.object({
        id: z.string(),
        token: z.string().min(1).max(200),
        commentId: z.string(),
        guestName: z.string().trim().min(1).max(100),
        body: z.string().min(1).max(4000),
      }),
    )
    .mutation(async ({ input }) => {
      const state = await loadCollaborationState(input.id);
      if (!state) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Share link is invalid, expired or revoked',
        });
      }
      try {
        const saved = await saveCollaborationState(
          replyAsGuest(state, input.commentId, {
            tokenHash: hashShareToken(input.token),
            id: crypto.randomUUID(),
            guestName: input.guestName,
            body: input.body,
          }),
        );
        return { summary: commentSummary(saved) };
      } catch {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Share link is invalid, expired or revoked',
        });
      }
    }),
  sharedWithMe: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user;
      const out = [];
      for (const state of await listCollaborationStates()) {
        if (state.ownerId === user.id) continue;
        const invite = state.invites.find((i) => i.email === user.email.toLowerCase());
        const role = effectiveRole(state, { id: user.id, email: user.email });
        if (!invite && !role) continue;
        const doc = await readDocFile(state.ownerId, state.documentId);
        out.push({
          documentId: state.documentId,
          name: doc?.name ?? 'Shared document',
          ownerId: state.ownerId,
          ownerEmail: state.ownerEmail,
          role: role ?? invite!.role,
          status: invite?.status ?? 'accepted',
          updatedAt: doc?.updatedAt ?? state.updatedAt,
          unresolvedComments: commentSummary(state).unresolved,
        });
      }
      out.sort(
        (a, b) =>
          b.updatedAt.localeCompare(a.updatedAt) || b.documentId.localeCompare(a.documentId),
      );
      return sortedKeysetPage(out, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'desc',
        keyOf: (row) => ({ key: row.updatedAt, id: row.documentId }),
      });
    }),
  addComment: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        layerId: z.string().nullable().optional(),
        body: z.string().min(1).max(4000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      if (!rolePermissions(access.role).comment) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Your role does not allow commenting' });
      }
      const commentId = crypto.randomUUID();
      const withComment = addComment(state, {
        id: commentId,
        authorId: ctx.session.user.id,
        authorName: ctx.session.user.name,
        x: input.x,
        y: input.y,
        layerId: input.layerId ?? null,
        body: input.body,
      });
      const { state: next, delivered } = deliverMentionNotifications(withComment, {
        commentId,
        authorId: ctx.session.user.id,
        authorName: ctx.session.user.name,
        body: input.body,
      });
      const saved = await saveCollaborationState(next);
      return {
        comment: saved.comments[saved.comments.length - 1],
        summary: commentSummary(saved),
        mentionsDelivered: delivered.length,
      };
    }),
  replyComment: protectedProcedure
    .input(z.object({ id: z.string(), commentId: z.string(), body: z.string().min(1).max(4000) }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      if (!rolePermissions(access.role).comment) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Your role does not allow commenting' });
      }
      if (!state.comments.some((c) => c.id === input.commentId)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      }
      const replyId = crypto.randomUUID();
      const withReply = replyToComment(state, input.commentId, {
        id: replyId,
        authorId: ctx.session.user.id,
        authorName: ctx.session.user.name,
        body: input.body,
      });
      const { state: next, delivered } = deliverMentionNotifications(withReply, {
        commentId: input.commentId,
        replyId,
        authorId: ctx.session.user.id,
        authorName: ctx.session.user.name,
        body: input.body,
      });
      const saved = await saveCollaborationState(next);
      return { summary: commentSummary(saved), mentionsDelivered: delivered.length };
    }),
  resolveComment: protectedProcedure
    .input(z.object({ id: z.string(), commentId: z.string(), resolved: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      const comment = state.comments.find((c) => c.id === input.commentId);
      if (!comment) throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      if (
        comment.authorId !== ctx.session.user.id &&
        !rolePermissions(access.role).resolveAnyComment
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the author or an editor can resolve this comment',
        });
      }
      const saved = await saveCollaborationState(
        setCommentResolved(state, input.commentId, input.resolved, ctx.session.user.id),
      );
      return { summary: commentSummary(saved) };
    }),
  deleteComment: protectedProcedure
    .input(z.object({ id: z.string(), commentId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      const comment = state.comments.find((c) => c.id === input.commentId);
      if (!comment) throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      if (
        comment.authorId !== ctx.session.user.id &&
        !rolePermissions(access.role).resolveAnyComment
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the author or an editor can delete this comment',
        });
      }
      const saved = await saveCollaborationState({
        ...state,
        comments: state.comments.filter((c) => c.id !== input.commentId),
        notifications: state.notifications.filter((n) => n.commentId !== input.commentId),
      });
      return { summary: commentSummary(saved) };
    }),
  markMentionsRead: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        notificationIds: z.array(z.string().max(160)).max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id);
      const user = { id: ctx.session.user.id, email: ctx.session.user.email };
      const { state: next, marked } = markMentionNotificationsRead(
        state,
        user,
        input.notificationIds,
      );
      const saved = marked > 0 ? await saveCollaborationState(next) : state;
      return { marked, mentions: mentionInbox(saved, user) };
    }),
  presenceHeartbeat: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        cursor: z
          .object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
          .nullable()
          .optional(),
        selectionLabel: z.string().max(200).nullable().optional(),
        selection: z
          .object({
            x: z.number().min(0).max(1),
            y: z.number().min(0).max(1),
            width: z.number().min(0).max(1),
            height: z.number().min(0).max(1),
          })
          .nullable()
          .optional(),
        layerId: z.string().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id);
      const saved = await saveCollaborationState(
        upsertPresence(state, {
          userId: ctx.session.user.id,
          name: ctx.session.user.name,
          cursor: input.cursor ?? null,
          selectionLabel: input.selectionLabel ?? null,
          selection: input.selection ?? null,
          layerId: input.layerId ?? null,
        }),
      );
      return { presence: activePresence(saved), lock: lockStatus(saved) };
    }),
  acquireEditLock: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const { state } = await collabFor(ctx.session.user, input.id, true);
    const result = acquireLock(state, { id: ctx.session.user.id, name: ctx.session.user.name });
    if (result.acquired) await saveCollaborationState(result.state);
    return { acquired: result.acquired, lock: result.heldBy };
  }),
  releaseEditLock: protectedProcedure
    .input(z.object({ id: z.string(), force: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      const force = input.force === true && access.role === 'owner';
      const saved = await saveCollaborationState(releaseLock(state, ctx.session.user.id, force));
      return { lock: lockStatus(saved) };
    }),
  cloudDocument: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { access, state } = await collabFor(ctx.session.user, input.id);
    return {
      documentId: input.id,
      name: access.doc.name,
      role: access.role,
      ownerId: access.ownerId,
      updatedAt: access.doc.updatedAt,
      versions: [...state.versions].reverse(),
      sync: syncStatus({
        localUpdatedAt: access.doc.updatedAt,
        cloudUpdatedAt: state.updatedAt,
        lastSyncedAt: state.sync.lastSyncedAt,
        queuedOps: state.sync.queuedOps.length,
        offline: state.sync.offline,
      }),
      queuedOps: state.sync.queuedOps,
      offline: state.sync.offline,
      lastSyncedAt: state.sync.lastSyncedAt,
    };
  }),
  saveCloudVersion: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        label: z.string().max(120).optional(),
        note: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id, true);
      const versionId = crypto.randomUUID();
      const sizeBytes = await saveVersionSnapshot(input.id, versionId, access.doc);
      const entry = {
        id: versionId,
        label: input.label?.trim() || `Version ${state.versions.length + 1}`,
        note: input.note ?? '',
        authorId: ctx.session.user.id,
        authorName: ctx.session.user.name,
        createdAt: new Date().toISOString(),
        checksum: contentChecksum(JSON.stringify(access.doc)),
        sizeBytes,
        layerCount: access.doc.layers.length,
        width: access.doc.width,
        height: access.doc.height,
      };
      const next = addVersionEntry(state, entry);
      const kept = new Set(next.versions.map((v) => v.id));
      for (const old of state.versions) {
        if (!kept.has(old.id)) await deleteVersionSnapshot(input.id, old.id);
      }
      await saveCollaborationState(next);
      return { version: entry, versions: [...next.versions].reverse() };
    }),
  restoreCloudVersion: protectedProcedure
    .input(z.object({ id: z.string(), versionId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id, true);
      if (!state.versions.some((v) => v.id === input.versionId)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Version not found' });
      }
      const snapshot = await loadVersionSnapshot(input.id, input.versionId);
      if (!snapshot)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Version snapshot missing' });
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (current) => ({ ...structuredClone(snapshot), id: current.id }),
        'Restore cloud version',
      );
      return { doc, versionId: input.versionId };
    }),
  deleteCloudVersion: protectedProcedure
    .input(z.object({ id: z.string(), versionId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id, true);
      await deleteVersionSnapshot(input.id, input.versionId);
      const saved = await saveCollaborationState({
        ...state,
        versions: state.versions.filter((v) => v.id !== input.versionId),
      });
      return { versions: [...saved.versions].reverse() };
    }),
  queueOfflineOperation: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        kind: z.string().min(1).max(80),
        label: z.string().min(1).max(200),
        target: z.string().max(120).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id);
      const saved = await saveCollaborationState(
        queueOfflineOp(state, {
          id: crypto.randomUUID(),
          kind: input.kind,
          label: input.label,
          target: input.target ?? null,
          queuedAt: new Date().toISOString(),
        }),
      );
      return { queuedOps: saved.sync.queuedOps, offline: saved.sync.offline };
    }),
  flushOfflineQueue: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const { state } = await collabFor(ctx.session.user, input.id);
    const { flushed, state: next } = flushOfflineQueue(state);
    const saved = await saveCollaborationState(next);
    return { flushed, lastSyncedAt: saved.sync.lastSyncedAt, queuedOps: saved.sync.queuedOps };
  }),
  setOfflineMode: protectedProcedure
    .input(z.object({ id: z.string(), offline: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id);
      const saved = await saveCollaborationState({
        ...state,
        sync: { ...state.sync, offline: input.offline },
      });
      return { offline: saved.sync.offline, queuedOps: saved.sync.queuedOps };
    }),
};
