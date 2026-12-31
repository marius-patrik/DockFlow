import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { NumericInput } from '@/components/numeric-input';
import { PanelError } from '@/components/panel-error';
import { PanelLoading } from '@/components/panel-loading';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { WorkspaceDataActions } from '@/components/WorkspaceDataActions';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { fetchAllWorkspacePages } from '@/lib/fetch-all-workspace-pages';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { buildInviteLink } from '@/lib/invite-link/build-invite-link';
import { parseInviteToken } from '@/lib/invite-link/parse-invite-token';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

type WorkspaceRole = 'owner' | 'admin' | 'member';
type InviteRole = 'admin' | 'member';

function slugFromName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Preferences → Workspaces (PLAN row 61): own workspaces, members,
 * invite links (create/copy once/revoke), accept by pasted link.
 * The server enforces every ceiling — owner invites admin/member,
 * admin invites member only, invites never grant owner or host
 * access — and this surface mirrors them so no offered control
 * only fails.
 */
export function WorkspaceInvites() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  // Page through every workspace (keyset cursor, database.md §22)
  // so the roster is never capped at the first page.
  const workspaces = useQuery({
    queryKey: trpc.workspaces.list.queryKey(),
    queryFn: () =>
      fetchAllWorkspacePages((cursor) =>
        client.workspaces.list.query({ limit: 100, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [acceptInput, setAcceptInput] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<InviteRole>('member');
  const [inviteDays, setInviteDays] = useState(7);
  const [acceptSubmitted, setAcceptSubmitted] = useState(false);
  const [createSubmitted, setCreateSubmitted] = useState(false);
  const acceptErrors = acceptSubmitted
    ? collectFormErrors([
        {
          fieldId: 'workspace-accept-invite',
          label: t('workspaces.acceptTitle'),
          message: parseInviteToken(acceptInput) ? null : t('workspaces.acceptInvalid'),
        },
      ])
    : [];
  const createErrors = createSubmitted
    ? validateRequiredText(
        [
          { fieldId: 'workspace-new-name', label: t('workspaces.name'), value: newName },
          { fieldId: 'workspace-new-slug', label: t('workspaces.slug'), value: newSlug },
        ],
        t('formFieldRequired'),
      )
    : [];
  const createErrorFor = (fieldId: string) =>
    createErrors.find((error) => error.fieldId === fieldId)?.message;
  const [createdLink, setCreatedLink] = useState<string | null>(null);

  const invalidate = () => {
    fireAndForget(
      'invalidate workspaces queries',
      queryClient.invalidateQueries(trpc.workspaces.pathFilter()),
    );
  };
  const onError = (error: { message: string }) => toast.add({ title: error.message });

  const createWorkspace = useMutation(
    trpc.workspaces.create.mutationOptions({
      onSuccess: (workspace) => {
        invalidate();
        setSelectedId(workspace.id);
        setNewName('');
        setNewSlug('');
        setCreateSubmitted(false);
      },
      onError,
    }),
  );
  const acceptInvite = useMutation(
    trpc.workspaces.acceptInvite.mutationOptions({
      onSuccess: (result) => {
        invalidate();
        setAcceptInput('');
        setAcceptSubmitted(false);
        toast.add({
          title: result.alreadyMember
            ? t('workspaces.alreadyMember', {
                workspace: result.name ?? t('invite.workspaceFallback'),
              })
            : t('workspaces.joined', { workspace: result.name ?? t('invite.workspaceFallback') }),
        });
      },
      onError,
    }),
  );
  const createInvite = useMutation(
    trpc.workspaces.createInvite.mutationOptions({
      onSuccess: (invite) => {
        invalidate();
        setCreatedLink(buildInviteLink(window.location.origin, invite.token));
        setInviteEmail('');
      },
      onError,
    }),
  );
  const revokeInvite = useMutation(
    trpc.workspaces.revokeInvite.mutationOptions({ onSuccess: invalidate, onError }),
  );

  const selected =
    workspaces.data?.find((workspace) => workspace.id === selectedId) ?? workspaces.data?.[0];
  const selectedRole = (selected?.role ?? 'member') as WorkspaceRole;
  const canInvite = selectedRole === 'owner' || selectedRole === 'admin';

  const members = useQuery({
    queryKey: trpc.workspaces.members.queryKey({ workspaceId: selected?.id ?? '' }),
    queryFn: () =>
      fetchAllWorkspacePages((cursor) =>
        client.workspaces.members.query({
          workspaceId: selected?.id ?? '',
          limit: 100,
          ...(cursor ? { cursor } : {}),
        }),
      ),
    enabled: Boolean(selected),
  });
  const invites = useQuery({
    queryKey: trpc.workspaces.listInvites.queryKey({ workspaceId: selected?.id ?? '' }),
    queryFn: () =>
      fetchAllWorkspacePages((cursor) =>
        client.workspaces.listInvites.query({
          workspaceId: selected?.id ?? '',
          limit: 100,
          ...(cursor ? { cursor } : {}),
        }),
      ),
    enabled: Boolean(selected && canInvite),
  });

  if (workspaces.isPending) return <PanelLoading label={t('workspaces.loading')} />;
  if (workspaces.isError) {
    return (
      <PanelError
        title={t('workspaces.loadError')}
        error={workspaces.error}
        onRetry={() => void workspaces.refetch()}
      />
    );
  }

  const copyLink = async (link: string) => {
    await navigator.clipboard.writeText(link);
    toast.add({ title: t('workspaces.copied') });
  };

  return (
    <div className="box-border w-full min-w-0 max-w-3xl space-y-6 px-6 pt-5 pb-10">
      <div>
        <h2 className="text-base font-medium">{t('workspaces.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('workspaces.description')}</p>
      </div>

      <section className="grid gap-2">
        <h3 className="text-sm font-medium">{t('workspaces.acceptTitle')}</h3>
        <FormErrorSummary errors={acceptErrors} />
        <div className="flex items-end gap-2">
          <label htmlFor="workspace-accept-invite" className="grid min-w-0 flex-1 gap-1 text-xs">
            <span>
              {t('workspaces.acceptTitle')}
              <RequiredMark />
            </span>
            <Input
              id="workspace-accept-invite"
              aria-label={t('workspaces.acceptTitle')}
              aria-required
              aria-invalid={acceptErrors.length > 0 || undefined}
              aria-describedby={
                acceptErrors.length > 0 ? 'workspace-accept-invite-error' : undefined
              }
              placeholder={t('workspaces.acceptPlaceholder')}
              value={acceptInput}
              onChange={(event) => setAcceptInput(event.target.value)}
            />
            {acceptErrors[0] ? (
              <span id="workspace-accept-invite-error" className="text-destructive">
                {acceptErrors[0].message}
              </span>
            ) : null}
          </label>
          <Button
            disabled={acceptInvite.isPending}
            onClick={() => {
              setAcceptSubmitted(true);
              const token = parseInviteToken(acceptInput);
              if (!token) {
                focusFormField('workspace-accept-invite');
                return;
              }
              acceptInvite.mutate({ token });
            }}
          >
            {t('workspaces.accept')}
          </Button>
        </div>
      </section>

      <section className="grid gap-2">
        {workspaces.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('workspaces.noWorkspaces')}</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {workspaces.data.map((workspace) => (
              <li key={workspace.id}>
                <Button
                  variant="row"
                  size="none"
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start"
                  aria-pressed={selected?.id === workspace.id}
                  onClick={() => {
                    setSelectedId(workspace.id);
                    setCreatedLink(null);
                  }}
                >
                  <span className="min-w-0 flex-1 text-start">
                    <span className="block truncate text-sm font-medium">{workspace.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {workspace.slug}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t(`workspaces.roles.${workspace.role}`)}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        <FormErrorSummary errors={createErrors} />
        <div className="flex flex-wrap items-end gap-2">
          <label htmlFor="workspace-new-name" className="grid min-w-0 gap-1 text-xs">
            <span>
              {t('workspaces.name')}
              <RequiredMark />
            </span>
            <Input
              id="workspace-new-name"
              aria-label={t('workspaces.name')}
              aria-required
              aria-invalid={createErrorFor('workspace-new-name') ? true : undefined}
              aria-describedby={
                createErrorFor('workspace-new-name') ? 'workspace-new-name-error' : undefined
              }
              placeholder={t('workspaces.name')}
              value={newName}
              onChange={(event) => {
                setNewName(event.target.value);
                setNewSlug(slugFromName(event.target.value));
              }}
            />
            {createErrorFor('workspace-new-name') ? (
              <span id="workspace-new-name-error" className="text-destructive">
                {createErrorFor('workspace-new-name')}
              </span>
            ) : null}
          </label>
          <label htmlFor="workspace-new-slug" className="grid min-w-0 gap-1 text-xs">
            <span>
              {t('workspaces.slug')}
              <RequiredMark />
            </span>
            <Input
              id="workspace-new-slug"
              aria-label={t('workspaces.slug')}
              aria-required
              aria-invalid={createErrorFor('workspace-new-slug') ? true : undefined}
              aria-describedby={
                createErrorFor('workspace-new-slug') ? 'workspace-new-slug-error' : undefined
              }
              placeholder={t('workspaces.slug')}
              value={newSlug}
              onChange={(event) => setNewSlug(event.target.value)}
            />
            {createErrorFor('workspace-new-slug') ? (
              <span id="workspace-new-slug-error" className="text-destructive">
                {createErrorFor('workspace-new-slug')}
              </span>
            ) : null}
          </label>
          <Button
            disabled={createWorkspace.isPending}
            onClick={() => {
              setCreateSubmitted(true);
              const errors = validateRequiredText(
                [
                  { fieldId: 'workspace-new-name', label: t('workspaces.name'), value: newName },
                  { fieldId: 'workspace-new-slug', label: t('workspaces.slug'), value: newSlug },
                ],
                t('formFieldRequired'),
              );
              const first = firstFormErrorFieldId(errors);
              if (first) {
                focusFormField(first);
                return;
              }
              createWorkspace.mutate({ name: newName.trim(), slug: newSlug.trim() });
            }}
          >
            {t('workspaces.create')}
          </Button>
        </div>
      </section>

      {selected ? (
        <>
          <WorkspaceDataActions workspace={selected} />
          <section className="grid gap-2">
            <h3 className="text-sm font-medium">
              {t('workspaces.members')} · {selected.name}
            </h3>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {(members.data ?? []).map((member) => (
                <li key={member.userId} className="flex items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{member.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {member.email}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t(`workspaces.roles.${member.role}`)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {canInvite ? (
            <section className="grid gap-2">
              <h3 className="text-sm font-medium">{t('workspaces.invites')}</h3>
              <div className="flex flex-wrap items-end gap-2">
                <label htmlFor="workspace-invite-email" className="grid gap-1 text-xs">
                  {t('workspaces.inviteEmail')}
                  <Input
                    id="workspace-invite-email"
                    type="email"
                    placeholder={t('workspaces.inviteEmailPlaceholder')}
                    value={inviteEmail}
                    onChange={(event) => setInviteEmail(event.target.value)}
                  />
                </label>
                <label htmlFor="workspace-invite-role" className="grid gap-1 text-xs">
                  {t('workspaces.inviteRole')}
                  <Select
                    value={inviteRole}
                    onValueChange={(next) => next && setInviteRole(next as InviteRole)}
                  >
                    <SelectTrigger
                      id="workspace-invite-role"
                      aria-label={t('workspaces.inviteRole')}
                      className="w-32"
                    >
                      <SelectValue>{t(`workspaces.roles.${inviteRole}`)}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {selectedRole === 'owner' ? (
                        <SelectItem value="admin">{t('workspaces.roles.admin')}</SelectItem>
                      ) : null}
                      <SelectItem value="member">{t('workspaces.roles.member')}</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <label htmlFor="workspace-invite-days" className="grid gap-1 text-xs">
                  {t('workspaces.inviteDays')}
                  <NumericInput
                    id="workspace-invite-days"
                    aria-label={t('workspaces.inviteDays')}
                    min={1}
                    max={30}
                    step={1}
                    className="w-24"
                    value={inviteDays}
                    onChange={setInviteDays}
                  />
                </label>
                <Button
                  disabled={createInvite.isPending}
                  onClick={() =>
                    createInvite.mutate({
                      workspaceId: selected.id,
                      email: inviteEmail.trim() || null,
                      role: selectedRole === 'owner' ? inviteRole : 'member',
                      expiresInDays: inviteDays,
                    })
                  }
                >
                  {t('workspaces.createInvite')}
                </Button>
              </div>
              {createdLink ? (
                <div className="grid gap-1 rounded-lg border border-border px-3 py-2 text-sm">
                  <p className="text-muted-foreground">{t('workspaces.inviteLinkOnce')}</p>
                  <div className="flex gap-2">
                    <Input readOnly value={createdLink} aria-label={t('workspaces.copyLink')} />
                    <Button variant="outline" onClick={() => void copyLink(createdLink)}>
                      {t('workspaces.copyLink')}
                    </Button>
                  </div>
                </div>
              ) : null}
              <h4 className="text-sm font-medium">{t('workspaces.pendingInvites')}</h4>
              {(invites.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('workspaces.noInvites')}</p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {(invites.data ?? []).map((invite) => {
                    const state = invite.revokedAt
                      ? t('workspaces.revoked')
                      : invite.acceptedAt
                        ? t('workspaces.accepted')
                        : t('workspaces.expires', {
                            date: new Date(invite.expiresAt).toLocaleDateString(),
                          });
                    return (
                      <li key={invite.id} className="flex items-center gap-3 px-4 py-2">
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {invite.email ?? '—'} · {t(`workspaces.roles.${invite.role}`)} · {state}
                        </span>
                        {!invite.acceptedAt && !invite.revokedAt ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={revokeInvite.isPending}
                            onClick={() =>
                              revokeInvite.mutate({
                                workspaceId: selected.id,
                                inviteId: invite.id,
                              })
                            }
                          >
                            {t('workspaces.revoke')}
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
