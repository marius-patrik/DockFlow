import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { FormErrorSummary, focusFormField } from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Link2, Lock, MessageSquare, Share2, Unlock, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CollaborationRequiredField } from '@/components/cad/collaboration-required-field';
import { FormErrorSummary, focusFormField } from '@/components/FormErrorSummary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { getAccountLocale } from '@/lib/date-time/account-locale';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import type { FormFieldError } from '@/lib/form-errors/form-error-types';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { withContentKeys } from '@/lib/with-content-keys';
import {
  type CadCollaborationFormMessages,
  cadCollaborationFormErrors,
} from '../../functions/cad-collaboration-form-errors';
import type { CadDesign } from '../../functions/cad-types';
import { getCadHost } from '../cad-host/get-cad-host';
import { CollaborationRequiredField } from './collaboration-required-field';

interface OpenedDesign {
  id: number;
  name: string;
  document: CadDesign;
  updatedAt: string;
}

type Role = 'view' | 'comment' | 'edit' | 'admin';
interface QueuedOp {
  id: string;
  kind: 'comment' | 'save';
  baseUpdatedAt: string;
  queuedAt: string;
  body?: string;
  document?: CadDesign;
}

/**
 * Collaboration sidebar section (Fusion parity §1): share by email
 * with roles, expiring/password/public links, presence with remote
 * selection colours, comments pinned to components/faces/edges with
 * replies, @mentions, markup sketch, activity feed, check-out lock,
 * shared-with-me, and an offline queue that syncs with conflicts
 * surfaced. Same server procedures agents get via MCP.
 */
export function CollaborationSection({
  design,
  designId,
  designName,
  selectedFeatureId,
  onOpen,
  onNotice,
}: {
  design: CadDesign;
  designId: number | null;
  designName: string;
  selectedFeatureId: string | null;
  onOpen: (row: OpenedDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const trpc = getCadHost().useCadApi();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [shareRole, setShareRole] = useState<Role>('view');
  const [linkDays, setLinkDays] = useState('7');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkPublic, setLinkPublic] = useState(false);
  const [createdLink, setCreatedLink] = useState<string | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [targetKind, setTargetKind] = useState<'design' | 'component' | 'face' | 'edge'>('design');
  const [replyBody, setReplyBody] = useState<Record<string, string>>({});
  const [shareErrors, setShareErrors] = useState<FormFieldError[]>([]);
  const [commentErrors, setCommentErrors] = useState<FormFieldError[]>([]);
  const [replyErrors, setReplyErrors] = useState<Record<string, FormFieldError[]>>({});
  const [strokes, setStrokes] = useState<{ x: number; y: number }[][]>([]);
  const drawing = useRef<{ x: number; y: number }[] | null>(null);
  const [queue, setQueue] = useState<QueuedOp[]>(() => {
    try {
      return JSON.parse(readScopedMirror('cad-offline-queue') ?? '[]') as QueuedOp[];
    } catch (error) {
      ignoreCaughtError(
        'read cad offline queue',
        error,
        'an unreadable offline queue reads as empty',
      );
      return [];
    }
  });

  const enabled = designId !== null;
  const state = useQuery({
    ...trpc.cad.collaboration.state.queryOptions({ id: designId ?? -1 }),
    enabled,
  });
  const shared = useQuery({
    queryKey: trpc.cad.collaboration.sharedWithMe.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.cad.collaboration.sharedWithMe.query({
          limit: 50,
          ...(cursor ? { cursor } : {}),
        }),
      ),
  });
  const notifications = useQuery(trpc.cad.collaboration.notifications.queryOptions());
  const presenceMutation = useMutation(trpc.cad.collaboration.presence.mutationOptions());
  const [presence, setPresence] = useState<
    {
      userId: string;
      userName: string;
      colour: string;
      activeComponent: string | null;
      selection: string[];
    }[]
  >([]);

  const selectedFeature = design.features.find((f) => f.id === selectedFeatureId);
  useEffect(() => {
    if (!enabled || designId === null) return;
    let cancelled = false;
    const beat = () => {
      presenceMutation
        .mutateAsync({
          id: designId,
          activeComponent: selectedFeature?.name ?? null,
          selection: selectedFeatureId ? [selectedFeatureId] : [],
        })
        .then((result) => {
          if (!cancelled) setPresence(result.presence);
        })
        .catch((error) => {
          ignoreCaughtError(
            'send cad collaboration presence',
            error,
            'a failed presence beat is retried on the next interval tick',
          );
        });
    };
    beat();
    const timer = setInterval(beat, 15_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled, designId, presenceMutation, selectedFeature?.name, selectedFeatureId]);

  const invalidate = () => {
    fireAndForget(
      'invalidate cad collaboration state queries',
      queryClient.invalidateQueries({
        queryKey: trpc.cad.collaboration.state.queryKey({ id: designId ?? -1 }),
      }),
    );
    fireAndForget(
      'invalidate cad collaboration sharedWithMe queries',
      queryClient.invalidateQueries({
        queryKey: trpc.cad.collaboration.sharedWithMe.queryKey(),
      }),
    );
  };
  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      onNotice(null);
      invalidate();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : t('cadCollab.failed'));
    }
  };

  const share = useMutation(trpc.cad.collaboration.share.mutationOptions());
  const setShareRoleMutation = useMutation(trpc.cad.collaboration.setShareRole.mutationOptions());
  const revokeShare = useMutation(trpc.cad.collaboration.revokeShare.mutationOptions());
  const createLink = useMutation(trpc.cad.collaboration.createLink.mutationOptions());
  const revokeLink = useMutation(trpc.cad.collaboration.revokeLink.mutationOptions());
  const commentAdd = useMutation(trpc.cad.collaboration.commentAdd.mutationOptions());
  const commentReply = useMutation(trpc.cad.collaboration.commentReply.mutationOptions());
  const commentResolve = useMutation(trpc.cad.collaboration.commentResolve.mutationOptions());
  const commentDelete = useMutation(trpc.cad.collaboration.commentDelete.mutationOptions());
  const lockAcquire = useMutation(trpc.cad.collaboration.lockAcquire.mutationOptions());
  const lockRelease = useMutation(trpc.cad.collaboration.lockRelease.mutationOptions());
  const offlineSync = useMutation(trpc.cad.collaboration.offlineSync.mutationOptions());

  const persistQueue = (next: QueuedOp[]) => {
    setQueue(next);
    writeScopedMirror('cad-offline-queue', JSON.stringify(next));
  };

  const data = state.data;
  const targetLabel =
    targetKind === 'design' ? designName : (selectedFeature?.name ?? t('cadCollab.noSelection'));
  const formMessages: CadCollaborationFormMessages = {
    required: t('formFieldRequired'),
    email: t('cadCollab.emailPlaceholder'),
    emailInvalid: t('cadCollab.emailInvalid'),
    comment: t('cadCollab.commentPlaceholder'),
    reply: t('cadCollab.replyPlaceholder'),
    queueOffline: t('cadCollab.queueOffline'),
    queueNeedsSavedVersion: t('cadCollab.queueNeedsSavedVersion'),
  };
  const formValues = (replyId = '') => ({
    email,
    commentBody,
    replyBody: replyBody[replyId] ?? '',
    replyFieldId: `cad-collab-reply-${replyId}`,
    designUpdatedAt: data?.designUpdatedAt,
  });
  const submitShare = () => {
    const errors = cadCollaborationFormErrors('share', formValues(), formMessages);
    setShareErrors(errors);
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    if (designId === null) return;
    fireAndForget(
      'share cad design',
      run(async () => {
        await share.mutateAsync({ id: designId, email: email.trim(), role: shareRole });
        setEmail('');
      }),
    );
  };
  const submitComment = () => {
    const errors = cadCollaborationFormErrors('comment', formValues(), formMessages);
    setCommentErrors(errors);
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    if (designId === null) return;
    fireAndForget(
      'add cad collaboration comment',
      run(async () => {
        await commentAdd.mutateAsync({
          id: designId,
          body: commentBody,
          target: {
            kind: targetKind,
            id: targetKind === 'design' ? '' : (selectedFeatureId ?? ''),
            label: targetLabel,
          },
          markup: strokes.map((points) => ({ colour: '#e11d48', points })),
        });
        setCommentBody('');
        setStrokes([]);
      }),
    );
  };
  const submitQueue = () => {
    const errors = cadCollaborationFormErrors('queue', formValues(), formMessages);
    setCommentErrors(errors);
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    persistQueue([
      ...queue,
      {
        id: crypto.randomUUID(),
        kind: 'comment',
        baseUpdatedAt: data?.designUpdatedAt ?? '',
        queuedAt: new Date().toISOString(),
        body: commentBody,
      },
    ]);
    setCommentBody('');
  };
  const submitReply = (commentId: string) => {
    const errors = cadCollaborationFormErrors('reply', formValues(commentId), formMessages);
    setReplyErrors({ ...replyErrors, [commentId]: errors });
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    if (designId === null) return;
    fireAndForget(
      'reply to cad collaboration comment',
      run(async () => {
        await commentReply.mutateAsync({
          id: designId,
          commentId,
          body: replyBody[commentId] ?? '',
        });
        setReplyBody({ ...replyBody, [commentId]: '' });
      }),
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Users className="size-3.5" /> {t('cadCollab.title')}
        {data && <span className="ms-auto">{t('cadCollab.yourRole', { role: data.role })}</span>}
      </div>
      <p className="text-xs text-muted-foreground">{t('cadCollab.hint')}</p>
      {!enabled && <p className="text-xs text-muted-foreground">{t('cadCollab.saveFirst')}</p>}

      {presence.length > 0 && (
        <ul className="space-y-1" aria-label={t('cadCollab.presence')}>
          {presence.map((entry) => (
            <li key={entry.userId} className="flex items-center gap-1.5 text-xs">
              <span
                className="inline-block size-2.5 rounded-full"
                style={{ background: entry.colour }}
              />
              <span className="font-medium">{entry.userName}</span>
              {entry.activeComponent && (
                <span className="text-muted-foreground">
                  {t('cadCollab.inComponent', { component: entry.activeComponent })}
                </span>
              )}
              {entry.selection.length > 0 && (
                <span style={{ color: entry.colour }}>
                  {t('cadCollab.selected', { items: entry.selection.join(', ') })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {(notifications.data?.items.length ?? 0) > 0 && (
        <div className="rounded-md border p-2 text-xs">
          <div className="font-medium">{t('cadCollab.mentions')}</div>
          {notifications.data?.items.slice(0, 5).map((n) => (
            <div
              key={`${n.designId}-${n.commentId}-${n.createdAt}`}
              className="text-muted-foreground"
            >
              {n.authorName}: {n.body}
            </div>
          ))}
        </div>
      )}

      {enabled && data?.permissions.share && (
        <div className="space-y-1.5">
          <FormErrorSummary errors={shareErrors} />
          <div className="flex items-end gap-1.5">
            <CollaborationRequiredField
              id="cad-collab-email"
              label={t('cadCollab.emailPlaceholder')}
              value={email}
              placeholder={t('cadCollab.emailPlaceholder')}
              errors={shareErrors}
              type="email"
              onChange={(value) => {
                setEmail(value);
                if (shareErrors.length > 0)
                  setShareErrors(
                    cadCollaborationFormErrors(
                      'share',
                      { ...formValues(), email: value },
                      formMessages,
                    ),
                  );
              }}
              onEnter={submitShare}
            />
            <select
              value={shareRole}
              onChange={(e) => setShareRole(e.target.value as Role)}
              aria-label={t('cadCollab.role')}
              className="rounded-md border bg-transparent px-1 text-xs"
            >
              {(['view', 'comment', 'edit', 'admin'] as Role[]).map((r) => (
                <option key={r} value={r}>
                  {t(`cadCollab.roles.${r}`)}
                </option>
              ))}
            </select>
            <Button size="sm" disabled={share.isPending} onClick={submitShare}>
              <Share2 className="size-3.5" /> {t('cadCollab.share')}
            </Button>
          </div>
          {data.shares.map((s) => (
            <div key={s.email} className="flex items-center gap-1.5 text-xs">
              <span className="truncate">
                {s.email}
                {!s.userId && ` (${t('cadCollab.pending')})`}
              </span>
              <select
                value={s.role}
                aria-label={t('cadCollab.role')}
                className="ms-auto rounded-md border bg-transparent px-1"
                onChange={(e) =>
                  void run(() =>
                    setShareRoleMutation.mutateAsync({
                      id: designId,
                      email: s.email,
                      role: e.target.value as Role,
                    }),
                  )
                }
              >
                {(['view', 'comment', 'edit', 'admin'] as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {t(`cadCollab.roles.${r}`)}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void run(() => revokeShare.mutateAsync({ id: designId, email: s.email }))
                }
              >
                {t('cadCollab.revoke')}
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="flex items-center gap-1">
              {t('cadCollab.expiresDays')}
              <Input
                value={linkDays}
                onChange={(e) => setLinkDays(e.target.value)}
                className="h-7 w-14"
                inputMode="numeric"
                aria-label={t('cadCollab.expiresDays')}
              />
            </span>
            <Input
              value={linkPassword}
              onChange={(e) => setLinkPassword(e.target.value)}
              placeholder={t('cadCollab.linkPassword')}
              className="h-7 w-28"
              type="password"
            />
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={linkPublic}
                onChange={(e) => setLinkPublic(e.target.checked)}
              />
              {t('cadCollab.publicLink')}
            </label>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void run(async () => {
                  const days = Number.parseInt(linkDays, 10);
                  const created = await createLink.mutateAsync({
                    id: designId,
                    role: 'view',
                    isPublic: linkPublic,
                    expiresInDays: Number.isFinite(days) && days > 0 ? days : undefined,
                    password: linkPassword || undefined,
                  });
                  setCreatedLink(`${window.location.origin}${created.path}`);
                })
              }
            >
              <Link2 className="size-3.5" /> {t('cadCollab.createLink')}
            </Button>
          </div>
          {createdLink && (
            <div className="flex gap-1.5">
              <Input value={createdLink} readOnly aria-label={t('cadCollab.createLink')} />
              <Button
                size="sm"
                variant="outline"
                onClick={() => void navigator.clipboard.writeText(createdLink)}
              >
                {t('cadCollab.copy')}
              </Button>
            </div>
          )}
          {data.links
            .filter((l) => !l.revokedAt)
            .map((l) => (
              <div key={l.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span>
                  {l.isPublic ? t('cadCollab.publicLink') : t(`cadCollab.roles.${l.role}`)}
                  {l.expiresAt &&
                    ` · ${t('cadCollab.expires', { date: new Date(l.expiresAt).toLocaleDateString(getAccountLocale().locale, { timeZone: getAccountLocale().timeZone }) })}`}
                  {l.hasPassword && ` · ${t('cadCollab.passwordSet')}`}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ms-auto"
                  onClick={() =>
                    void run(() => revokeLink.mutateAsync({ id: designId, linkId: l.id }))
                  }
                >
                  {t('cadCollab.revoke')}
                </Button>
              </div>
            ))}
          <p className="text-xs text-muted-foreground">{data.guestAccess}</p>
        </div>
      )}

      {enabled && data && (
        <div className="flex items-center gap-1.5 text-xs">
          {data.lock ? (
            <>
              <Lock className="size-3.5" />
              <span>
                {t('cadCollab.checkedOutBy', {
                  name: data.lock.userName,
                  date: new Date(data.lock.expiresAt).toLocaleString(getAccountLocale().locale, {
                    timeZone: getAccountLocale().timeZone,
                  }),
                })}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="ms-auto"
                onClick={() => void run(() => lockRelease.mutateAsync({ id: designId }))}
              >
                <Unlock className="size-3.5" /> {t('cadCollab.releaseLock')}
              </Button>
            </>
          ) : (
            data.permissions.lock && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void run(() => lockAcquire.mutateAsync({ id: designId, hours: 8 }))}
              >
                <Lock className="size-3.5" /> {t('cadCollab.checkOut')}
              </Button>
            )
          )}
        </div>
      )}

      {enabled && data?.permissions.comment && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs">
            <MessageSquare className="size-3.5" />
            <select
              value={targetKind}
              onChange={(e) => setTargetKind(e.target.value as typeof targetKind)}
              aria-label={t('cadCollab.pinTo')}
              className="rounded-md border bg-transparent px-1"
            >
              {(['design', 'component', 'face', 'edge'] as const).map((kind) => (
                <option key={kind} value={kind}>
                  {t(`cadCollab.targets.${kind}`)}
                </option>
              ))}
            </select>
            <span className="truncate text-muted-foreground">{targetLabel}</span>
          </div>
          <FormErrorSummary errors={commentErrors} />
          <CollaborationRequiredField
            id="cad-collab-comment"
            label={t('cadCollab.commentPlaceholder')}
            value={commentBody}
            placeholder={t('cadCollab.commentPlaceholder')}
            errors={commentErrors}
            onChange={(value) => {
              setCommentBody(value);
              if (commentErrors.length > 0)
                setCommentErrors(
                  cadCollaborationFormErrors(
                    'comment',
                    { ...formValues(), commentBody: value },
                    formMessages,
                  ),
                );
            }}
            onEnter={submitComment}
          />
          <svg
            viewBox="0 0 100 40"
            className="h-16 w-full touch-none rounded-md border bg-muted/30"
            role="img"
            aria-label={t('cadCollab.markup')}
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              drawing.current = [
                {
                  x: (e.clientX - rect.left) / rect.width,
                  y: (e.clientY - rect.top) / rect.height,
                },
              ];
            }}
            onPointerMove={(e) => {
              if (!drawing.current) return;
              const rect = e.currentTarget.getBoundingClientRect();
              drawing.current.push({
                x: (e.clientX - rect.left) / rect.width,
                y: (e.clientY - rect.top) / rect.height,
              });
            }}
            onPointerUp={() => {
              if (drawing.current && drawing.current.length > 1) {
                const stroke = drawing.current;
                setStrokes((prev) => [...prev, stroke]);
              }
              drawing.current = null;
            }}
          >
            {withContentKeys(strokes, (stroke) => stroke.map((p) => `${p.x},${p.y}`).join(' ')).map(
              ({ key, item: stroke }) => (
                <polyline
                  key={key}
                  fill="none"
                  stroke="#e11d48"
                  strokeWidth="1.5"
                  points={stroke.map((p) => `${p.x * 100},${p.y * 40}`).join(' ')}
                />
              ),
            )}
          </svg>
          <div className="flex gap-1.5">
            <Button size="sm" disabled={commentAdd.isPending} onClick={submitComment}>
              {t('cadCollab.addComment')}
            </Button>
            {strokes.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setStrokes([])}>
                {t('cadCollab.clearMarkup')}
              </Button>
            )}
            <Button size="sm" variant="outline" className="ms-auto" onClick={submitQueue}>
              {t('cadCollab.queueOffline')}
            </Button>
          </div>
        </div>
      )}

      {data?.comments.map((comment) => (
        <div
          key={comment.id}
          className={cn('rounded-md border p-2 text-xs', comment.resolved && 'opacity-60')}
        >
          <div className="font-medium">
            {comment.authorName}
            <span className="ms-1 font-normal text-muted-foreground">
              {t(`cadCollab.targets.${comment.target.kind}`)}
              {comment.target.label && `: ${comment.target.label}`}
              {comment.markup.length > 0 && ` · ${t('cadCollab.markup')}`}
            </span>
          </div>
          <div>{comment.body}</div>
          {comment.replies.map((reply) => (
            <div key={reply.id} className="mt-1 ps-3 text-muted-foreground">
              <span className="font-medium text-foreground">{reply.authorName}</span> {reply.body}
            </div>
          ))}
          {enabled && data.permissions.comment && (
            <>
              <FormErrorSummary errors={replyErrors[comment.id] ?? []} />
              <div className="mt-1.5 flex items-end gap-1.5">
                <CollaborationRequiredField
                  id={`cad-collab-reply-${comment.id}`}
                  label={t('cadCollab.replyPlaceholder')}
                  value={replyBody[comment.id] ?? ''}
                  placeholder={t('cadCollab.replyPlaceholder')}
                  errors={replyErrors[comment.id] ?? []}
                  onChange={(value) => {
                    setReplyBody({ ...replyBody, [comment.id]: value });
                    if ((replyErrors[comment.id] ?? []).length > 0)
                      setReplyErrors({
                        ...replyErrors,
                        [comment.id]: cadCollaborationFormErrors(
                          'reply',
                          { ...formValues(comment.id), replyBody: value },
                          formMessages,
                        ),
                      });
                  }}
                  onEnter={() => submitReply(comment.id)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={commentReply.isPending}
                  onClick={() => submitReply(comment.id)}
                >
                  {t('cadCollab.reply')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void run(() =>
                      commentResolve.mutateAsync({
                        id: designId,
                        commentId: comment.id,
                        resolved: !comment.resolved,
                      }),
                    )
                  }
                >
                  {comment.resolved ? t('cadCollab.reopen') : t('cadCollab.resolve')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void run(() =>
                      commentDelete.mutateAsync({ id: designId, commentId: comment.id }),
                    )
                  }
                >
                  {t('cadCollab.delete')}
                </Button>
              </div>
            </>
          )}
        </div>
      ))}

      {queue.length > 0 && enabled && (
        <div className="flex items-center gap-1.5 text-xs">
          <span>{t('cadCollab.queued', { count: queue.length })}</span>
          <Button
            size="sm"
            variant="outline"
            className="ms-auto"
            onClick={() =>
              void run(async () => {
                const result = await offlineSync.mutateAsync({
                  id: designId,
                  ops: queue.map((op) => ({
                    id: op.id,
                    kind: op.kind,
                    baseUpdatedAt: op.baseUpdatedAt,
                    queuedAt: op.queuedAt,
                    ...(op.body !== undefined ? { body: op.body } : {}),
                    ...(op.document !== undefined ? { document: op.document } : {}),
                  })),
                });
                persistQueue(queue.filter((op) => !result.applied.includes(op.id)));
                if (result.conflicts.length > 0) {
                  onNotice(t('cadCollab.syncConflicts', { count: result.conflicts.length }));
                }
              })
            }
          >
            {t('cadCollab.syncNow')}
          </Button>
        </div>
      )}

      {(shared.data?.length ?? 0) > 0 && (
        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">
            {t('cadCollab.sharedWithMe')}
          </div>
          {shared.data?.map((entry) => (
            <Button
              variant="row"
              size="sm"
              key={entry.id}
              type="button"
              className="block w-full truncate rounded-md px-2 py-1 text-start text-xs hover:bg-muted"
              onClick={() =>
                void run(async () => {
                  const opened = await queryClient.fetchQuery(
                    trpc.cad.get.queryOptions({ id: entry.id }),
                  );
                  onOpen(opened);
                })
              }
            >
              {entry.name} · {entry.ownerName} · {t(`cadCollab.roles.${entry.role}`)}
            </Button>
          ))}
        </div>
      )}

      {(data?.activity.length ?? 0) > 0 && (
        <div className="space-y-0.5">
          <div className="text-xs font-medium text-muted-foreground">{t('cadCollab.activity')}</div>
          {data?.activity.slice(0, 10).map((entry) => (
            <div key={entry.id} className="text-xs text-muted-foreground">
              {new Date(entry.createdAt).toLocaleString(getAccountLocale().locale, {
                timeZone: getAccountLocale().timeZone,
              })}{' '}
              · {entry.summary}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
