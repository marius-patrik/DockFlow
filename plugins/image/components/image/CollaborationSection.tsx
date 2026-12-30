import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { focusFormField } from '@dockflow/lib/components/FormErrorSummary';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { CollabRequiredField } from '@/components/image/collab-required-field';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

interface QueuedComment {
  x: number;
  y: number;
  body: string;
}

/** Slice 13 panel section: collaboration, cloud & sharing (§24) —
 * invite to edit/view/comment, share-for-review links (token shown once),
 * comment pins with replies/@mentions/resolve, live presence + edit lock,
 * cloud version history, offline cache/queue + sync state, shared
 * libraries, document-font activation, local stock search/place/license,
 * team workspace and web/mobile companion status. All state is
 * server-side per document (image.* auto-MCP); the last collaboration
 * state and failed comments are cached in localStorage for offline use. */
export function CollaborationSection({
  doc,
  activeLayer,
  onDone,
}: {
  doc: Doc;
  activeLayer: string | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const state = useQuery(trpc.image.collaborationState.queryOptions({ id: doc.id }));
  const shared = useQuery(trpc.image.sharedWithMe.queryOptions());
  const team = useQuery(trpc.image.teamWorkspace.queryOptions());
  const fonts = useQuery(trpc.image.documentFonts.queryOptions({ id: doc.id }));
  const libraries = useQuery(trpc.image.sharedLibraries.queryOptions());
  const stockStatus = useQuery(trpc.image.stockLicenseStatus.queryOptions({ id: doc.id }));
  const uid = useId();
  const [stockQuery, setStockQuery] = useState('');
  const stock = useQuery(trpc.image.searchStock.queryOptions({ query: stockQuery }));
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === 'undefined' ? 1280 : window.innerWidth,
  );
  const companion = useQuery(
    trpc.image.webCompanionStatus.queryOptions({
      width: viewportWidth,
      touch: typeof window !== 'undefined' && 'ontouchstart' in window,
    }),
  );
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'viewer' | 'commenter' | 'editor'>('editor');
  const [linkRole, setLinkRole] = useState<'viewer' | 'commenter'>('commenter');
  const [shareToken, setShareToken] = useState('');
  const [redeemToken, setRedeemToken] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commentX, setCommentX] = useState(50);
  const [commentY, setCommentY] = useState(50);
  const [replyBody, setReplyBody] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [versionLabel, setVersionLabel] = useState('');
  const [libraryName, setLibraryName] = useState('');
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  const [log, setLog] = useState<string[]>([]);
  const [queuedComments, setQueuedComments] = useState<QueuedComment[]>(() => {
    try {
      return JSON.parse(readScopedMirror(`dockflow-image-queued-comments-${doc.id}`) ?? '[]');
    } catch (error) {
      ignoreCaughtError(
        'read queued image comments',
        error,
        'an unreadable queued-comment list reads as empty',
      );
      return [];
    }
  });

  const refresh = {
    onSuccess: () => {
      state.refetch();
      shared.refetch();
      team.refetch();
      fonts.refetch();
      libraries.refetch();
      stockStatus.refetch();
      onDone();
    },
    onError: (e: { message: string }) => setLog([e.message]),
  };
  const invite = useMutation(trpc.image.inviteToEdit.mutationOptions(refresh));
  const respond = useMutation(trpc.image.respondToInvite.mutationOptions(refresh));
  const revokeInvite = useMutation(trpc.image.revokeInvite.mutationOptions(refresh));
  const createLink = useMutation(
    trpc.image.createShareLink.mutationOptions({
      onSuccess: (r) => {
        setShareToken(r.token);
        setLog(['Share link created — copy the token now, it is shown once']);
        refresh.onSuccess();
      },
      onError: refresh.onError,
    }),
  );
  const revokeLink = useMutation(trpc.image.revokeShareLink.mutationOptions(refresh));
  const redeem = useMutation(trpc.image.redeemShareLink.mutationOptions(refresh));
  const addComment = useMutation(trpc.image.addComment.mutationOptions(refresh));
  const reply = useMutation(trpc.image.replyComment.mutationOptions(refresh));
  const resolve = useMutation(trpc.image.resolveComment.mutationOptions(refresh));
  const deleteComment = useMutation(trpc.image.deleteComment.mutationOptions(refresh));
  const markMentionsRead = useMutation(trpc.image.markMentionsRead.mutationOptions(refresh));
  const heartbeat = useMutation(trpc.image.presenceHeartbeat.mutationOptions());
  const acquireLock = useMutation(trpc.image.acquireEditLock.mutationOptions(refresh));
  const releaseLock = useMutation(trpc.image.releaseEditLock.mutationOptions(refresh));
  const saveVersion = useMutation(trpc.image.saveCloudVersion.mutationOptions(refresh));
  const restoreVersion = useMutation(trpc.image.restoreCloudVersion.mutationOptions(refresh));
  const deleteVersion = useMutation(trpc.image.deleteCloudVersion.mutationOptions(refresh));
  const queueOp = useMutation(trpc.image.queueOfflineOperation.mutationOptions(refresh));
  const flushQueue = useMutation(trpc.image.flushOfflineQueue.mutationOptions(refresh));
  const setOffline = useMutation(trpc.image.setOfflineMode.mutationOptions(refresh));
  const shareLibrary = useMutation(trpc.image.shareLibrary.mutationOptions(refresh));
  const activateFont = useMutation(trpc.image.activateFont.mutationOptions(refresh));
  const placeStock = useMutation(trpc.image.placeStock.mutationOptions(refresh));
  const licenseStock = useMutation(trpc.image.licenseStock.mutationOptions(refresh));

  // Presence heartbeat while the panel is open (server TTL expires stale).
  // The interval is keyed by document; each beat reads the latest payload.
  const heartbeatRef = useRef({
    mutate: heartbeat.mutate,
    payload: null as null | {
      id: string;
      cursor: { x: number; y: number };
      selectionLabel: string | null;
      selection: { x: number; y: number; width: number; height: number } | null;
      layerId: string | null;
    },
  });
  useEffect(() => {
    heartbeatRef.current = {
      mutate: heartbeat.mutate,
      payload: {
        id: doc.id,
        cursor: { x: commentX / 100, y: commentY / 100 },
        selectionLabel: doc.selection ? `${doc.selection.kind} selection` : null,
        selection:
          doc.selection && doc.width > 0 && doc.height > 0
            ? {
                x: doc.selection.x / doc.width,
                y: doc.selection.y / doc.height,
                width: doc.selection.width / doc.width,
                height: doc.selection.height / doc.height,
              }
            : null,
        layerId: activeLayer,
      },
    };
  });
  useEffect(() => {
    const beat = () => {
      const { mutate, payload } = heartbeatRef.current;
      if (payload?.id === doc.id) mutate(payload);
    };
    beat();
    const timer = setInterval(beat, 20_000);
    return () => clearInterval(timer);
  }, [doc.id]);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Offline cache: last known collaboration state survives a dropped link.
  useEffect(() => {
    if (state.data) {
      try {
        writeScopedMirror(
          `dockflow-image-collab-cache-${doc.id}`,
          JSON.stringify({
            role: state.data.role,
            unresolved: state.data.comments.unresolved,
            sync: state.data.sync.message,
            cachedAt: new Date().toISOString(),
          }),
        );
      } catch {
        // Cache is best-effort.
      }
    }
  }, [state.data, doc.id]);

  const persistQueued = (next: QueuedComment[]) => {
    setQueuedComments(next);
    try {
      writeScopedMirror(`dockflow-image-queued-comments-${doc.id}`, JSON.stringify(next));
    } catch {
      // Queue is best-effort.
    }
  };

  const fieldErrors = (fieldId: string, label: string, value: string) =>
    submitted[fieldId]
      ? validateRequiredText([{ fieldId, label, value }], t('formFieldRequired'))
      : [];
  const inviteErrors = fieldErrors('image-collab-invite-email', 'Invite email', inviteEmail);
  const redeemErrors = fieldErrors('image-collab-redeem-token', 'Share token', redeemToken);
  const commentErrors = fieldErrors('image-collab-comment-body', 'Pin comment', commentBody);
  const replyErrors = fieldErrors('image-collab-reply-body', 'Reply', replyBody);
  const libraryErrors = fieldErrors('image-collab-library-name', 'Library name', libraryName);
  // Blank submit explains itself (summary + inline + focus) instead of
  // a silently disabled button; valid submit clears the submitted flag.
  const guardSubmit = (fieldId: string, value: string, run: () => void) => {
    if (!value.trim()) {
      setSubmitted((prev) => ({ ...prev, [fieldId]: true }));
      focusFormField(fieldId);
      return;
    }
    setSubmitted((prev) => ({ ...prev, [fieldId]: false }));
    run();
  };

  const submitComment = () => {
    const queued = { x: commentX / 100, y: commentY / 100, body: commentBody };
    addComment.mutate(
      { id: doc.id, ...queued, layerId: activeLayer },
      {
        onSuccess: () => setCommentBody(''),
        onError: () => {
          persistQueued([...queuedComments, queued]);
          setCommentBody('');
          setLog(['Offline — comment queued locally, flush when reconnected']);
        },
      },
    );
  };

  const submitInvite = () =>
    guardSubmit('image-collab-invite-email', inviteEmail, () =>
      invite.mutate({
        id: doc.id,
        email: inviteEmail.trim(),
        role: inviteRole,
        expiresDays: 30,
      }),
    );
  const submitRedeem = () =>
    guardSubmit('image-collab-redeem-token', redeemToken, () =>
      redeem.mutate({ id: doc.id, token: redeemToken.trim() }),
    );
  const submitReply = (commentId: string) =>
    guardSubmit('image-collab-reply-body', replyBody, () => {
      reply.mutate({ id: doc.id, commentId, body: replyBody });
      setReplyBody('');
      setReplyTo(null);
    });
  const submitLibrary = (collab: NonNullable<typeof state.data>) =>
    guardSubmit('image-collab-library-name', libraryName, () =>
      shareLibrary.mutate({
        id: doc.id,
        name: libraryName.trim(),
        kind: 'library',
        visibility: 'team',
        sharedWith: collab.state.invites
          .filter((i) => i.status === 'accepted')
          .map((i) => ({ email: i.email, role: i.role })),
        itemCount: doc.layers.length,
      }),
    );

  const data = state.data;
  const cached = (() => {
    try {
      return JSON.parse(readScopedMirror(`dockflow-image-collab-cache-${doc.id}`) ?? 'null');
    } catch (error) {
      ignoreCaughtError(
        'read cached image collaboration state',
        error,
        'an unreadable collaboration cache reads as no cache',
      );
      return null;
    }
  })();

  return (
    <details>
      <summary className="cursor-pointer font-medium">
        Collaboration &amp; cloud
        {data && data.comments.unresolved > 0 ? ` (${data.comments.unresolved} unresolved)` : ''}
      </summary>
      <div className="mt-1 flex flex-col gap-2">
        {!data && cached && (
          <div className="text-xs opacity-80">
            Offline cache: role {cached.role} · {cached.unresolved} unresolved · {cached.sync} ·
            cached {cached.cachedAt}
          </div>
        )}
        {data && (
          <>
            <div className="text-xs opacity-80">
              Your role: {data.role} · {data.sync.message} · presence:{' '}
              {data.presence
                .map(
                  (p) =>
                    `${p.name}${p.cursor ? ` @${Math.round(p.cursor.x * 100)}%,${Math.round(p.cursor.y * 100)}%` : ''}${p.selection ? ` [${Math.round(p.selection.width * 100)}%×${Math.round(p.selection.height * 100)}% selection]` : ''}`,
                )
                .join(', ') || 'just you'}
              {data.lock ? ` · edit lock held by ${data.lock.name}` : ' · no edit lock'}
            </div>
            <div className={rowCls}>
              <Button
                size="sm"
                variant="outline"
                onClick={() => acquireLock.mutate({ id: doc.id })}
              >
                Acquire edit lock
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => releaseLock.mutate({ id: doc.id })}
              >
                Release lock
              </Button>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={data.state.sync.offline}
                  onChange={(e) => setOffline.mutate({ id: doc.id, offline: e.target.checked })}
                />
                Offline mode
              </label>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  queueOp.mutate({
                    id: doc.id,
                    kind: 'edit',
                    label: 'Queued edit',
                    target: activeLayer,
                  })
                }
              >
                Queue offline op ({data.state.sync.queuedOps.length})
              </Button>
              <Button size="sm" variant="outline" onClick={() => flushQueue.mutate({ id: doc.id })}>
                Sync now
              </Button>
            </div>

            <div>
              <div className={labelCls}>Invite to edit / view / comment</div>
              <CollabRequiredField
                id="image-collab-invite-email"
                label="Invite email"
                value={inviteEmail}
                onChange={setInviteEmail}
                onSubmit={submitInvite}
                errors={inviteErrors}
                placeholder="email@example.com"
              >
                <select
                  aria-label="Invite role"
                  className={inputCls}
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
                >
                  <option value="editor">Editor</option>
                  <option value="commenter">Commenter</option>
                  <option value="viewer">Viewer</option>
                </select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={invite.isPending}
                  onClick={submitInvite}
                >
                  Invite
                </Button>
              </CollabRequiredField>
              {data.state.invites.map((i) => (
                <div key={i.id} className={rowCls}>
                  <span>
                    {i.email} · {i.role} · {i.status}
                  </span>
                  {data.permissions.share && i.status !== 'revoked' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => revokeInvite.mutate({ id: doc.id, inviteId: i.id })}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
              {(shared.data?.items ?? [])
                .filter((s) => s.status === 'pending')
                .map((s) => (
                  <div key={s.documentId} className={rowCls}>
                    <span>
                      Invited to {s.name} as {s.role}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => respond.mutate({ id: s.documentId, accept: true })}
                    >
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => respond.mutate({ id: s.documentId, accept: false })}
                    >
                      Decline
                    </Button>
                  </div>
                ))}
              {team.data && (
                <div className="text-xs opacity-80">
                  Team: {team.data.summary.sharedWithMe} shared with you ·{' '}
                  {team.data.summary.sharedByMe} shared by you · {team.data.summary.pendingInvites}{' '}
                  pending invites · {team.data.summary.libraries} libraries (
                  {team.data.summary.libraryItems} items)
                </div>
              )}
            </div>

            <div>
              <div className={labelCls}>Share for review</div>
              <CollabRequiredField
                id="image-collab-redeem-token"
                label="Share token"
                value={redeemToken}
                onChange={setRedeemToken}
                onSubmit={submitRedeem}
                errors={redeemErrors}
                placeholder="Paste share token"
                inputClassName="w-40"
                before={
                  <>
                    <select
                      aria-label="Link role"
                      className={inputCls}
                      value={linkRole}
                      onChange={(e) => setLinkRole(e.target.value as typeof linkRole)}
                    >
                      <option value="commenter">Can comment</option>
                      <option value="viewer">Can view</option>
                    </select>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        createLink.mutate({
                          id: doc.id,
                          role: linkRole,
                          allowGuestComment: linkRole === 'commenter',
                          expiresDays: 30,
                        })
                      }
                    >
                      Create share link
                    </Button>
                  </>
                }
              >
                <Button
                  size="sm"
                  variant="outline"
                  disabled={redeem.isPending}
                  onClick={submitRedeem}
                >
                  Redeem
                </Button>
              </CollabRequiredField>
              {shareToken && (
                <div className="break-all text-xs opacity-80">Token (shown once): {shareToken}</div>
              )}
              {data.state.links.map((l) => (
                <div key={l.id} className={rowCls}>
                  <span>
                    {l.label} · {l.role} · redeemed {l.redeemCount}×
                    {l.revokedAt ? ' · revoked' : ''}
                    {l.expiresAt ? ` · expires ${l.expiresAt.slice(0, 10)}` : ''}
                  </span>
                  {data.permissions.share && !l.revokedAt && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => revokeLink.mutate({ id: doc.id, linkId: l.id })}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </div>

            <div>
              <div className={labelCls}>
                Comments ({data.comments.unresolved} unresolved / {data.comments.total})
                {data.mentions.unread > 0
                  ? ` · ${data.mentions.unread} unread @mention${data.mentions.unread === 1 ? '' : 's'}`
                  : ''}
              </div>
              {data.mentions.notifications.length > 0 && (
                <div className="mb-1">
                  {data.mentions.notifications.slice(0, 5).map((n) => (
                    <div key={n.id} className={rowCls}>
                      <span className={n.readAt ? 'opacity-60' : ''}>
                        {n.readAt ? '○' : '●'} {n.authorName} mentioned you: {n.excerpt}
                      </span>
                      {!n.readAt && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={markMentionsRead.isPending}
                          onClick={() =>
                            markMentionsRead.mutate({ id: doc.id, notificationIds: [n.id] })
                          }
                        >
                          Mark read
                        </Button>
                      )}
                    </div>
                  ))}
                  {data.mentions.unread > 1 && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={markMentionsRead.isPending}
                      onClick={() => markMentionsRead.mutate({ id: doc.id })}
                    >
                      Mark all mentions read
                    </Button>
                  )}
                </div>
              )}
              <CollabRequiredField
                id="image-collab-comment-body"
                label="Pin comment"
                value={commentBody}
                onChange={setCommentBody}
                onSubmit={() =>
                  guardSubmit('image-collab-comment-body', commentBody, submitComment)
                }
                errors={commentErrors}
                placeholder="Pin comment… @mention"
                inputClassName="min-w-40 flex-1"
                before={
                  <>
                    <NumericInput
                      id={`${uid}-pin-x`}
                      className={`${inputCls} w-14`}
                      min={0}
                      max={100}
                      step={1}
                      value={commentX}
                      onChange={setCommentX}
                      aria-label="Pin X percent"
                    />
                    <NumericInput
                      id={`${uid}-pin-y`}
                      className={`${inputCls} w-14`}
                      min={0}
                      max={100}
                      step={1}
                      value={commentY}
                      onChange={setCommentY}
                      aria-label="Pin Y percent"
                    />
                  </>
                }
              >
                <Button
                  size="sm"
                  variant="outline"
                  disabled={addComment.isPending}
                  onClick={() =>
                    guardSubmit('image-collab-comment-body', commentBody, submitComment)
                  }
                >
                  Add pin
                </Button>
                {queuedComments.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      for (const q of queuedComments) addComment.mutate({ id: doc.id, ...q });
                      persistQueued([]);
                    }}
                  >
                    Flush {queuedComments.length} queued
                  </Button>
                )}
              </CollabRequiredField>
              {[...data.state.comments]
                .sort((a, b) => Number(a.resolved) - Number(b.resolved))
                .map((c) => (
                  <div key={c.id} className="mt-1 text-xs">
                    <div className={rowCls}>
                      <span>
                        {c.resolved ? '✓' : '●'} {c.authorName} @ {Math.round(c.x * 100)}%,
                        {Math.round(c.y * 100)}%: {c.body}
                      </span>
                      <Button size="sm" variant="outline" onClick={() => setReplyTo(c.id)}>
                        Reply
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          resolve.mutate({ id: doc.id, commentId: c.id, resolved: !c.resolved })
                        }
                      >
                        {c.resolved ? 'Reopen' : 'Resolve'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => deleteComment.mutate({ id: doc.id, commentId: c.id })}
                      >
                        Delete
                      </Button>
                    </div>
                    {c.replies.map((r) => (
                      <div key={r.id} className="ps-4 opacity-80">
                        {r.authorName}: {r.body}
                      </div>
                    ))}
                    {replyTo === c.id && (
                      <div className="ps-4">
                        <CollabRequiredField
                          id="image-collab-reply-body"
                          label="Reply"
                          value={replyBody}
                          onChange={setReplyBody}
                          onSubmit={() => submitReply(c.id)}
                          errors={replyErrors}
                          placeholder="Reply…"
                          inputClassName="min-w-40 flex-1"
                        >
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={reply.isPending}
                            onClick={() => submitReply(c.id)}
                          >
                            Send reply
                          </Button>
                        </CollabRequiredField>
                      </div>
                    )}
                  </div>
                ))}
            </div>

            <div>
              <div className={labelCls}>Cloud version history</div>
              <div className={rowCls}>
                <input
                  className={inputCls}
                  placeholder="Version label"
                  aria-label="Version label"
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    saveVersion.mutate({ id: doc.id, label: versionLabel || undefined })
                  }
                >
                  Save version
                </Button>
              </div>
              {[...data.state.versions].reverse().map((v) => (
                <div key={v.id} className={rowCls}>
                  <span>
                    {v.label} · {v.authorName} · {v.createdAt.slice(0, 16).replace('T', ' ')} ·{' '}
                    {v.layerCount} layers · #{v.checksum}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => restoreVersion.mutate({ id: doc.id, versionId: v.id })}
                  >
                    Restore
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => deleteVersion.mutate({ id: doc.id, versionId: v.id })}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>

            <div>
              <div className={labelCls}>Shared libraries &amp; presets</div>
              <CollabRequiredField
                id="image-collab-library-name"
                label="Library name"
                value={libraryName}
                onChange={setLibraryName}
                onSubmit={() => submitLibrary(data)}
                errors={libraryErrors}
                placeholder="Library name"
              >
                <Button
                  size="sm"
                  variant="outline"
                  disabled={shareLibrary.isPending}
                  onClick={() => submitLibrary(data)}
                >
                  Share with team
                </Button>
              </CollabRequiredField>
              {libraries.data?.map((l) => (
                <div key={l.id} className="text-xs opacity-80">
                  {l.name} · {l.kind} · {l.visibility} · {l.itemCount} items
                </div>
              ))}
            </div>

            {fonts.data && (
              <div>
                <div className={labelCls}>Document fonts</div>
                {fonts.data.status.length === 0 && (
                  <div className="text-xs opacity-80">No type layers — no document fonts.</div>
                )}
                {fonts.data.status.map((f) => (
                  <div key={f.family} className={rowCls}>
                    <span>
                      {f.family} · {f.status}
                    </span>
                    {f.available && !f.activated && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => activateFont.mutate({ id: doc.id, family: f.family })}
                      >
                        Activate
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div>
              <div className={labelCls}>Stock assets (watermark preview, license on use)</div>
              <div className={rowCls}>
                <input
                  className={inputCls}
                  placeholder="Search stock…"
                  aria-label="Search stock"
                  value={stockQuery}
                  onChange={(e) => setStockQuery(e.target.value)}
                />
              </div>
              {stock.data?.assets.map((a) => (
                <div key={a.id} className={rowCls}>
                  <span>
                    {a.title} · {a.category} · {a.width}×{a.height} · {a.license}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => placeStock.mutate({ id: doc.id, assetId: a.id })}
                  >
                    Place
                  </Button>
                </div>
              ))}
              {stockStatus.data?.placed.map((p) => (
                <div key={p.layerId} className={rowCls}>
                  <span>
                    {p.layerName}:{' '}
                    {p.licensed ? 'licensed' : 'watermark preview — license required on export'}
                  </span>
                  {!p.licensed && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => licenseStock.mutate({ id: doc.id, assetId: p.assetId })}
                    >
                      License
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {companion.data && (
              <div className="text-xs opacity-80">
                Web/mobile companion: {companion.data.formFactor} ({companion.data.widthPx}px) ·{' '}
                {companion.data.layout} · {companion.data.coEditing}
              </div>
            )}
          </>
        )}
        {log.map((line) => (
          <div key={line} className="text-xs opacity-80">
            {line}
          </div>
        ))}
      </div>
    </details>
  );
}
