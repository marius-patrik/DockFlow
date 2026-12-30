import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Heart, KeyRound, Mail, Plus, RefreshCw, ShieldBan, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  isArmoredGpgPublicKey,
  isValidEmail,
  parseSshPublicKey,
  shortenKeyBlob,
} from '@/lib/github-account';
import type { GitHubRoute } from '@/lib/github-route';
import { githubSessionsQueryPolicy } from '@/lib/github-sessions-query-policy';
import { githubSessionsViewState } from '@/lib/github-sessions-view-state';
import { useTRPC } from '@/lib/trpc';
} from '../../functions/github-account';
import type { GitHubRoute } from '../../functions/github-route';
import { getForgeHost } from '../forge-host/get-forge-host';
import { CodespacesSection, CopilotSection } from './codespaces-copilot';
import {
  githubErrorToast,
  relativeTime,
  SettingsSection,
  selectClassName,
  ToggleRow,
  UserChip,
  useInvalidateGitHub,
} from './shared';

/**
 * GitHub account settings (parity slice 10, .agents/notes/requirements/github.md §1):
 * SSH authentication/signing keys, GPG keys, email addresses with
 * primary-email privacy, blocked users, social accounts and Sponsors.
 * Personal access tokens have no user-token API — noted in the UI
 * rather than faked. Sessions/security log are web-only too, so the
 * section links to the connected host's own pages (PLAN 90).
 */

function SshKeysSection() {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const keys = useQuery(trpc.integrations.githubSshKeys.queryOptions());
  const [title, setTitle] = useState('');
  const [key, setKey] = useState('');
  const [kind, setKind] = useState<'authentication' | 'signing'>('authentication');
  const [submitted, setSubmitted] = useState(false);
  const add = useMutation(
    trpc.integrations.githubAddSshKey.mutationOptions({
      onSuccess: () => {
        invalidate();
        setTitle('');
        setKey('');
        setSubmitted(false);
        toast.add({ title: t('repository.accountPage.sshAdded') });
      },
      onError: githubErrorToast(t('repository.accountPage.sshAddFailed')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteSshKey.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.accountPage.sshDeleteFailed')),
    }),
  );
  const parsed = key.trim() ? parseSshPublicKey(key) : null;
  const validate = () =>
    collectFormErrors([
      {
        fieldId: 'github-ssh-title',
        label: t('repository.accountPage.sshTitleAria'),
        message: title.trim() ? null : t('formFieldRequired'),
      },
      {
        fieldId: 'github-ssh-key',
        label: t('repository.accountPage.sshKeyAria'),
        message: parsed
          ? null
          : key.trim()
            ? t('repository.accountPage.sshInvalid')
            : t('formFieldRequired'),
      },
    ]);
  const formErrors = submitted ? validate() : [];
  const titleError = formErrors.find((e) => e.fieldId === 'github-ssh-title');
  const keyError = formErrors.find((e) => e.fieldId === 'github-ssh-key');
  const submitAdd = () => {
    setSubmitted(true);
    const first = validate()[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    add.mutate({ title: title.trim(), key: key.trim(), kind });
  };
  return (
    <SettingsSection
      title={t('repository.accountPage.sshTitle')}
      description={t('repository.accountPage.sshDescription')}
    >
      {keys.isPending ? (
        <Skeleton className="h-16" />
      ) : keys.isError ? (
        <PanelError error={keys.error} />
      ) : keys.data.length ? (
        keys.data.map((entry) => {
          const entryParsed = parseSshPublicKey(entry.key);
          return (
            <div key={`${entry.kind}-${entry.id}`} className="flex items-center gap-2 text-sm">
              <KeyRound className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{entry.title}</span>{' '}
                <Badge variant="outline" className="text-mini">
                  {entry.kind === 'signing'
                    ? t('repository.accountPage.sshKindSigning')
                    : t('repository.accountPage.sshKindAuthentication')}
                </Badge>
                <span className="block truncate font-mono text-xs text-muted-foreground">
                  {entryParsed
                    ? `${entryParsed.type}${entryParsed.bits ? ` ${entryParsed.bits}` : ''} ${shortenKeyBlob(entryParsed.blob)}`
                    : shortenKeyBlob(entry.key)}
                  {entry.createdAt
                    ? ` · ${t('repository.accountPage.addedAgo', { time: relativeTime(entry.createdAt) })}`
                    : ''}
                  {entry.lastUsed
                    ? ` · ${t('repository.accountPage.lastUsed', { time: relativeTime(entry.lastUsed) })}`
                    : ''}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('repository.accountPage.deleteSshKey', { title: entry.title })}
                disabled={remove.isPending}
                onClick={() => remove.mutate({ id: entry.id, kind: entry.kind })}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          );
        })
      ) : (
        <p className="text-sm text-muted-foreground">{t('repository.accountPage.noSshKeys')}</p>
      )}
      <FormErrorSummary errors={formErrors} />
      <div className="flex flex-wrap items-end gap-1.5">
        <span className="grid gap-1">
          <label htmlFor="github-ssh-title" className="text-xs text-muted-foreground">
            {t('repository.accountPage.sshTitleAria')}
            <RequiredMark />
          </label>
          <Input
            id="github-ssh-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                submitAdd();
              }
            }}
            placeholder={t('repository.accountPage.sshTitlePlaceholder')}
            className="h-7 w-44 text-xs"
            aria-required="true"
            aria-invalid={!!titleError}
            aria-describedby={titleError ? 'github-ssh-title-error' : undefined}
          />
          {titleError ? (
            <span id="github-ssh-title-error" className="text-xs text-destructive">
              {titleError.message}
            </span>
          ) : null}
        </span>
        <select
          value={kind}
          onChange={(event) => setKind(event.target.value as typeof kind)}
          className={selectClassName}
          aria-label={t('repository.accountPage.sshKindAria')}
        >
          <option value="authentication">{t('repository.accountPage.sshAuthentication')}</option>
          <option value="signing">{t('repository.accountPage.sshSigning')}</option>
        </select>
      </div>
      <span className="grid gap-1">
        <label htmlFor="github-ssh-key" className="text-xs text-muted-foreground">
          {t('repository.accountPage.sshKeyAria')}
          <RequiredMark />
        </label>
        <Textarea
          id="github-ssh-key"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
              event.preventDefault();
              submitAdd();
            }
          }}
          placeholder="ssh-ed25519 AAAA… comment"
          className="min-h-16 font-mono text-xs"
          aria-required="true"
          aria-invalid={!!keyError}
          aria-describedby={keyError ? 'github-ssh-key-error' : undefined}
        />
        {keyError ? (
          <span id="github-ssh-key-error" className="text-xs text-destructive">
            {keyError.message}
          </span>
        ) : null}
      </span>
      <Button size="sm" className="justify-self-start" disabled={add.isPending} onClick={submitAdd}>
        <Plus className="size-3.5" /> {t('repository.accountPage.addSshKey')}
      </Button>
    </SettingsSection>
  );
}

function GpgKeysSection() {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const keys = useQuery(trpc.integrations.githubGpgKeys.queryOptions());
  const [armored, setArmored] = useState('');
  const add = useMutation(
    trpc.integrations.githubAddGpgKey.mutationOptions({
      onSuccess: () => {
        invalidate();
        setArmored('');
        toast.add({ title: t('repository.accountPage.gpgAdded') });
      },
      onError: githubErrorToast(t('repository.accountPage.gpgAddFailed')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteGpgKey.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.accountPage.gpgDeleteFailed')),
    }),
  );
  return (
    <SettingsSection
      title={t('repository.accountPage.gpgTitle')}
      description={t('repository.accountPage.gpgDescription')}
    >
      {keys.isPending ? (
        <Skeleton className="h-16" />
      ) : keys.isError ? (
        <PanelError error={keys.error} />
      ) : keys.data.length ? (
        keys.data.map((entry) => (
          <div key={entry.id} className="flex items-center gap-2 text-sm">
            <KeyRound className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="font-medium">{entry.name || entry.keyId}</span>
              <span className="block truncate font-mono text-xs text-muted-foreground">
                {entry.keyId}
                {entry.fingerprint ? ` · ${entry.fingerprint}` : ''}
                {entry.expiresAt
                  ? ` · ${t('repository.accountPage.expires', { time: relativeTime(entry.expiresAt) })}`
                  : ''}
              </span>
              <span className="flex flex-wrap gap-1 pt-0.5">
                {entry.canSign ? (
                  <Badge variant="outline">{t('repository.accountPage.canSign')}</Badge>
                ) : null}
                {entry.canEncryptComms ? (
                  <Badge variant="outline">{t('repository.accountPage.canEncrypt')}</Badge>
                ) : null}
                {entry.canCertify ? (
                  <Badge variant="outline">{t('repository.accountPage.canCertify')}</Badge>
                ) : null}
                {entry.emails.map((email) => (
                  <Badge key={email.email} variant="secondary">
                    {email.email}
                    {email.verified ? ' ✓' : ''}
                  </Badge>
                ))}
              </span>
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('repository.accountPage.deleteGpgKey', { keyId: entry.keyId })}
              disabled={remove.isPending}
              onClick={() => remove.mutate({ id: entry.id })}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">{t('repository.accountPage.noGpgKeys')}</p>
      )}
      <Textarea
        value={armored}
        onChange={(event) => setArmored(event.target.value)}
        placeholder="-----BEGIN PGP PUBLIC KEY BLOCK-----"
        className="min-h-20 font-mono text-xs"
        aria-label={t('repository.accountPage.gpgKeyAria')}
      />
      {armored.trim() && !isArmoredGpgPublicKey(armored) ? (
        <p className="text-xs text-destructive">{t('repository.accountPage.gpgInvalid')}</p>
      ) : null}
      <Button
        size="sm"
        className="justify-self-start"
        disabled={!isArmoredGpgPublicKey(armored) || add.isPending}
        onClick={() => add.mutate({ armoredPublicKey: armored.trim() })}
      >
        <Plus className="size-3.5" /> {t('repository.accountPage.addGpgKey')}
      </Button>
    </SettingsSection>
  );
}

function EmailsSection() {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const emails = useQuery(trpc.integrations.githubEmails.queryOptions());
  const [draft, setDraft] = useState('');
  const add = useMutation(
    trpc.integrations.githubAddEmail.mutationOptions({
      onSuccess: () => {
        invalidate();
        setDraft('');
        toast.add({ title: t('repository.accountPage.emailAdded') });
      },
      onError: githubErrorToast(t('repository.accountPage.emailAddFailed')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteEmail.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.accountPage.emailDeleteFailed')),
    }),
  );
  const visibility = useMutation(
    trpc.integrations.githubSetPrimaryEmailVisibility.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.accountPage.emailPrivacyFailed')),
    }),
  );
  const primary = emails.data?.find((email) => email.primary);
  return (
    <SettingsSection
      title={t('repository.accountPage.emailsTitle')}
      description={t('repository.accountPage.emailsDescription')}
    >
      {emails.isPending ? (
        <Skeleton className="h-16" />
      ) : emails.isError ? (
        <PanelError error={emails.error} />
      ) : (
        emails.data.map((entry) => (
          <div key={entry.email} className="flex items-center gap-2 text-sm">
            <Mail className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{entry.email}</span>
            {entry.primary ? <Badge>{t('repository.accountPage.primary')}</Badge> : null}
            <Badge variant={entry.verified ? 'secondary' : 'outline'}>
              {entry.verified
                ? t('repository.accountPage.verified')
                : t('repository.accountPage.unverified')}
            </Badge>
            {entry.visibility ? (
              <Badge variant="outline">
                {entry.visibility === 'private'
                  ? t('repository.accountPage.visibilityPrivate')
                  : entry.visibility === 'public'
                    ? t('repository.accountPage.visibilityPublic')
                    : entry.visibility}
              </Badge>
            ) : null}
            {!entry.primary ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('repository.accountPage.deleteEmail', { email: entry.email })}
                disabled={remove.isPending}
                onClick={() => remove.mutate({ email: entry.email })}
              >
                <Trash2 className="size-3.5" />
              </Button>
            ) : null}
          </div>
        ))
      )}
      {primary ? (
        <ToggleRow
          label={t('repository.accountPage.keepPrivate')}
          description={t('repository.accountPage.keepPrivateDescription')}
          checked={primary.visibility === 'private'}
          disabled={visibility.isPending}
          onChange={(checked) => visibility.mutate({ private: checked })}
        />
      ) : null}
      <div className="flex items-center gap-1.5">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="you@example.com"
          className="h-7 w-56 text-xs"
          aria-label={t('repository.accountPage.newEmailAria')}
        />
        <Button
          size="sm"
          disabled={!isValidEmail(draft) || add.isPending}
          onClick={() => add.mutate({ email: draft.trim() })}
        >
          <Plus className="size-3.5" /> {t('repository.accountPage.addEmail')}
        </Button>
      </div>
    </SettingsSection>
  );
}

function BlockedUsersSection({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const blocked = useQuery(trpc.integrations.githubBlockedUsers.queryOptions());
  const [draft, setDraft] = useState('');
  const [blockErrors, setBlockErrors] = useState<ReturnType<typeof collectFormErrors>>([]);
  const block = useMutation(
    trpc.integrations.githubBlockUser.mutationOptions({
      onSuccess: () => {
        invalidate();
        setDraft('');
      },
      onError: githubErrorToast(t('repository.accountPage.blockFailed')),
    }),
  );
  const unblock = useMutation(
    trpc.integrations.githubUnblockUser.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.accountPage.unblockFailed')),
    }),
  );
  return (
    <SettingsSection
      title={t('repository.accountPage.blockedTitle')}
      description={t('repository.accountPage.blockedDescription')}
    >
      {blocked.isPending ? (
        <Skeleton className="h-12" />
      ) : blocked.isError ? (
        <PanelError error={blocked.error} />
      ) : blocked.data.length ? (
        blocked.data.map((user) =>
          user ? (
            <div key={user.login} className="flex items-center gap-2 text-sm">
              <ShieldBan className="size-4 shrink-0 text-muted-foreground" />
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 flex-1 text-start"
                onClick={() => navigate({ kind: 'profile', login: user.login })}
              >
                <UserChip user={user} />
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={unblock.isPending}
                onClick={() => unblock.mutate({ login: user.login })}
              >
                {t('repository.accountPage.unblock')}
              </Button>
            </div>
          ) : null,
        )
      ) : (
        <p className="text-sm text-muted-foreground">{t('repository.accountPage.noBlocked')}</p>
      )}
      <FormErrorSummary errors={blockErrors} />
      <div className="grid gap-1">
        <Label htmlFor="github-block-username" className="text-xs">
          {t('repository.accountPage.usernameAria')}
          <RequiredMark />
        </Label>
        <div className="flex items-center gap-1.5">
          <Input
            id="github-block-username"
            aria-required
            aria-invalid={blockErrors.length ? true : undefined}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t('repository.accountPage.usernamePlaceholder')}
            className="h-7 w-48 text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={block.isPending}
            onClick={() => {
              const login = draft.trim();
              const errors = collectFormErrors([
                {
                  fieldId: 'github-block-username',
                  label: t('repository.accountPage.usernameAria'),
                  message: /^[A-Za-z0-9-]{1,39}$/.test(login)
                    ? null
                    : t('repository.accountPage.usernameInvalid'),
                },
              ]);
              setBlockErrors(errors);
              if (errors[0]) {
                focusFormField(errors[0].fieldId);
                return;
              }
              block.mutate({ login });
            }}
          >
            {t('repository.accountPage.blockUser')}
          </Button>
        </div>
        {blockErrors.map((error) => (
          <p key={error.fieldId} role="alert" className="text-xs text-destructive">
            {error.message}
          </p>
        ))}
      </div>
    </SettingsSection>
  );
}

function SponsorsSection({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const sponsors = useQuery(trpc.integrations.githubSponsors.queryOptions());
  return (
    <SettingsSection
      title={t('repository.accountPage.sponsorsTitle')}
      description={t('repository.accountPage.sponsorsDescription')}
    >
      {sponsors.isPending ? (
        <Skeleton className="h-16" />
      ) : sponsors.isError ? (
        <PanelError error={sponsors.error} />
      ) : (
        <>
          <p className="text-sm">
            {t('repository.accountPage.listing')}{' '}
            <Badge variant={sponsors.data.hasSponsorsListing ? 'secondary' : 'outline'}>
              {sponsors.data.hasSponsorsListing
                ? t('repository.accountPage.live')
                : t('repository.accountPage.notSetUp')}
            </Badge>{' '}
            <span className="text-muted-foreground">
              ·{' '}
              {t('repository.accountPage.sponsorsSummary', {
                sponsors: sponsors.data.sponsorsTotal,
                sponsoring: sponsors.data.sponsoringTotal,
              })}
            </span>
          </p>
          {sponsors.data.sponsoring.map((entry) => (
            <div key={entry.login} className="flex items-center gap-2 text-sm">
              <Heart className="size-4 shrink-0 text-muted-foreground" />
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 flex-1 text-start"
                onClick={() => navigate({ kind: 'profile', login: entry.login })}
              >
                <UserChip user={{ login: entry.login, avatarUrl: entry.avatarUrl }} />
              </Button>
              <span className="text-xs text-muted-foreground">
                {entry.tierName ? `${entry.tierName} · ` : ''}
                {entry.monthlyPriceInDollars
                  ? t('repository.accountPage.perMonth', { price: entry.monthlyPriceInDollars })
                  : t('repository.accountPage.customAmount')}
                {entry.privacyLevel === 'PRIVATE'
                  ? ` · ${t('repository.accountPage.private')}`
                  : ''}
              </span>
            </div>
          ))}
          {sponsors.data.sponsors.length ? (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">
                {t('repository.accountPage.yourSponsors')}
              </span>
              {sponsors.data.sponsors.map((user) =>
                user ? (
                  <Button
                    variant="ghost"
                    size="default"
                    key={user.login}
                    type="button"
                    onClick={() => navigate({ kind: 'profile', login: user.login })}
                  >
                    <UserChip user={user} />
                  </Button>
                ) : null,
              )}
            </p>
          ) : null}
        </>
      )}
    </SettingsSection>
  );
}

function SocialAccountsSection() {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const accounts = useQuery(trpc.integrations.githubSocialAccounts.queryOptions());
  const [draft, setDraft] = useState('');
  const add = useMutation(
    trpc.integrations.githubAddSocialAccount.mutationOptions({
      onSuccess: () => {
        invalidate();
        setDraft('');
      },
      onError: githubErrorToast(t('repository.accountPage.socialAddFailed')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteSocialAccount.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.accountPage.socialRemoveFailed')),
    }),
  );
  let draftValid = false;
  try {
    draftValid = new URL(draft.trim()).protocol.startsWith('http');
  } catch (error) {
    ignoreCaughtError(
      'validate social account URL draft',
      error,
      'an unparseable draft URL reads as invalid',
    );
    draftValid = false;
  }
  return (
    <SettingsSection
      title={t('repository.accountPage.socialTitle')}
      description={t('repository.accountPage.socialDescription')}
    >
      {accounts.isPending ? (
        <Skeleton className="h-12" />
      ) : accounts.isError ? (
        <PanelError error={accounts.error} />
      ) : accounts.data.length ? (
        accounts.data.map((account) => (
          <div key={account.url} className="flex items-center gap-2 text-sm">
            <Badge variant="outline">{account.provider}</Badge>
            <span className="min-w-0 flex-1 truncate">{account.url}</span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('repository.accountPage.removeSocial', { url: account.url })}
              disabled={remove.isPending}
              onClick={() => remove.mutate({ url: account.url })}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">{t('repository.accountPage.noSocial')}</p>
      )}
      <div className="flex items-center gap-1.5">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="https://…"
          className="h-7 w-64 text-xs"
          aria-label={t('repository.accountPage.socialUrlAria')}
        />
        <Button
          size="sm"
          disabled={!draftValid || add.isPending}
          onClick={() => add.mutate({ url: draft.trim() })}
        >
          <Plus className="size-3.5" /> {t('repository.accountPage.addLink')}
        </Button>
      </div>
    </SettingsSection>
  );
}

function SessionsSection({ focused }: { focused: boolean }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  // Never cached: re-verify the connected host on mount/focus/reconnect
  // so links never point at a host disconnected or replaced elsewhere.
  const sessions = useQuery(
    trpc.integrations.githubSessions.queryOptions(undefined, githubSessionsQueryPolicy()),
  );
  // A failed or in-flight re-check keeps the last good handoff links
  // on screen; only a first load with nothing to show is an error.
  const view = githubSessionsViewState(sessions);
  const trpc = getForgeHost().useForgeApi();
  const sessions = useQuery(trpc.integrations.githubSessions.queryOptions());
  return (
    <SettingsSection
      title={t('repository.accountPage.sessionsTitle')}
      description={t('repository.accountPage.sessionsDescription')}
    >
      {view.kind === 'loading' ? (
        <Skeleton className="h-12" />
      ) : view.kind === 'error' ? (
        <PanelError error={view.error} onRetry={() => void sessions.refetch()} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {t('repository.accountPage.sessionsNote', { hostname: view.data.hostname })}
          </p>
          {view.refreshError ? (
            <p role="alert" className="text-sm text-destructive">
              {view.refreshError instanceof Error
                ? view.refreshError.message
                : t('panelState.errorFallback')}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <a className="underline" href={view.data.sessionsUrl} target="_blank" rel="noreferrer">
              {t('repository.accountPage.sessionsOpen')}
            </a>
            <a
              className="underline"
              href={view.data.securityLogUrl}
              target="_blank"
              rel="noreferrer"
            >
              {t('repository.accountPage.securityLogOpen')}
            </a>
            <Button
              size="sm"
              variant="ghost"
              disabled={view.refreshing}
              aria-busy={view.refreshing}
              onClick={() => void sessions.refetch()}
            >
              <RefreshCw className="size-3.5" /> {t('repository.refresh')}
            </Button>
          </div>
        </>
      )}
    </SettingsSection>
  );
}

export function AccountSettings({
  navigate,
  section,
}: {
  navigate: (route: GitHubRoute) => void;
  section?: GitHubAccountSection | undefined;
}) {
  const { t } = useTranslation();
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-3 p-3">
        <SshKeysSection />
        <GpgKeysSection />
        <EmailsSection />
        <BlockedUsersSection navigate={navigate} />
        <SponsorsSection navigate={navigate} />
        <SocialAccountsSection />
        <CodespacesSection />
        <CopilotSection />
        <SessionsSection focused={section === 'sessions' || section === 'security-log'} />
        <p className="text-xs text-muted-foreground">{t('repository.accountPage.tokensNote')}</p>
      </div>
    </ScrollArea>
  );
}
