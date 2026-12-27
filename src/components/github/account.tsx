import { useMutation, useQuery } from '@tanstack/react-query';
import { Heart, KeyRound, Mail, Plus, ShieldBan, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  formatSponsorTier,
  isArmoredGpgPublicKey,
  isValidEmail,
  parseSshPublicKey,
  shortenKeyBlob,
} from '@/lib/github-account';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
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
 * GitHub account settings (parity slice 10, docs/parity/github.md §1):
 * SSH authentication/signing keys, GPG keys, email addresses with
 * primary-email privacy, blocked users, social accounts and Sponsors.
 * Personal access tokens and sessions have no user-token API — noted
 * in the UI rather than faked.
 */

function SshKeysSection() {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const keys = useQuery(trpc.integrations.githubSshKeys.queryOptions());
  const [title, setTitle] = useState('');
  const [key, setKey] = useState('');
  const [kind, setKind] = useState<'authentication' | 'signing'>('authentication');
  const add = useMutation(
    trpc.integrations.githubAddSshKey.mutationOptions({
      onSuccess: () => {
        invalidate();
        setTitle('');
        setKey('');
        toast.add({ title: 'SSH key added' });
      },
      onError: githubErrorToast('Could not add SSH key'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteSshKey.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete SSH key'),
    }),
  );
  const parsed = key.trim() ? parseSshPublicKey(key) : null;
  return (
    <SettingsSection
      title="SSH keys"
      description="Authentication keys push/pull over SSH; signing keys sign commits. Paste a public key only."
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
                <Badge variant="outline" className="text-[10px]">
                  {entry.kind}
                </Badge>
                <span className="block truncate font-mono text-xs text-muted-foreground">
                  {entryParsed
                    ? `${entryParsed.type}${entryParsed.bits ? ` ${entryParsed.bits}` : ''} ${shortenKeyBlob(entryParsed.blob)}`
                    : shortenKeyBlob(entry.key)}
                  {entry.createdAt ? ` · added ${relativeTime(entry.createdAt)}` : ''}
                  {entry.lastUsed ? ` · last used ${relativeTime(entry.lastUsed)}` : ''}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Delete SSH key ${entry.title}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate({ id: entry.id, kind: entry.kind })}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          );
        })
      ) : (
        <p className="text-sm text-muted-foreground">No SSH keys on this account.</p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Title (e.g. MacBook)"
          className="h-7 w-44 text-xs"
          aria-label="SSH key title"
        />
        <select
          value={kind}
          onChange={(event) => setKind(event.target.value as typeof kind)}
          className={selectClassName}
          aria-label="SSH key kind"
        >
          <option value="authentication">Authentication</option>
          <option value="signing">Signing</option>
        </select>
      </div>
      <Textarea
        value={key}
        onChange={(event) => setKey(event.target.value)}
        placeholder="ssh-ed25519 AAAA… comment"
        className="min-h-16 font-mono text-xs"
        aria-label="SSH public key"
      />
      {key.trim() && !parsed ? (
        <p className="text-xs text-destructive">
          That is not a recognised OpenSSH public key line.
        </p>
      ) : null}
      <Button
        size="sm"
        className="justify-self-start"
        disabled={!title.trim() || !parsed || add.isPending}
        onClick={() => add.mutate({ title: title.trim(), key: key.trim(), kind })}
      >
        <Plus className="size-3.5" /> Add SSH key
      </Button>
    </SettingsSection>
  );
}

function GpgKeysSection() {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const keys = useQuery(trpc.integrations.githubGpgKeys.queryOptions());
  const [armored, setArmored] = useState('');
  const add = useMutation(
    trpc.integrations.githubAddGpgKey.mutationOptions({
      onSuccess: () => {
        invalidate();
        setArmored('');
        toast.add({ title: 'GPG key added' });
      },
      onError: githubErrorToast('Could not add GPG key'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteGpgKey.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete GPG key'),
    }),
  );
  return (
    <SettingsSection
      title="GPG keys"
      description="Public keys that verify your signed commits and tags."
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
                {entry.expiresAt ? ` · expires ${relativeTime(entry.expiresAt)}` : ''}
              </span>
              <span className="flex flex-wrap gap-1 pt-0.5">
                {entry.canSign ? <Badge variant="outline">sign</Badge> : null}
                {entry.canEncryptComms ? <Badge variant="outline">encrypt</Badge> : null}
                {entry.canCertify ? <Badge variant="outline">certify</Badge> : null}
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
              aria-label={`Delete GPG key ${entry.keyId}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate({ id: entry.id })}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">No GPG keys on this account.</p>
      )}
      <Textarea
        value={armored}
        onChange={(event) => setArmored(event.target.value)}
        placeholder="-----BEGIN PGP PUBLIC KEY BLOCK-----"
        className="min-h-20 font-mono text-xs"
        aria-label="Armored GPG public key"
      />
      {armored.trim() && !isArmoredGpgPublicKey(armored) ? (
        <p className="text-xs text-destructive">
          Paste an armored PGP public key block — never a private key.
        </p>
      ) : null}
      <Button
        size="sm"
        className="justify-self-start"
        disabled={!isArmoredGpgPublicKey(armored) || add.isPending}
        onClick={() => add.mutate({ armoredPublicKey: armored.trim() })}
      >
        <Plus className="size-3.5" /> Add GPG key
      </Button>
    </SettingsSection>
  );
}

function EmailsSection() {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const emails = useQuery(trpc.integrations.githubEmails.queryOptions());
  const [draft, setDraft] = useState('');
  const add = useMutation(
    trpc.integrations.githubAddEmail.mutationOptions({
      onSuccess: () => {
        invalidate();
        setDraft('');
        toast.add({ title: 'Email added — check your inbox to verify' });
      },
      onError: githubErrorToast('Could not add email'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteEmail.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete email'),
    }),
  );
  const visibility = useMutation(
    trpc.integrations.githubSetPrimaryEmailVisibility.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not change email privacy'),
    }),
  );
  const primary = emails.data?.find((email) => email.primary);
  return (
    <SettingsSection title="Email addresses" description="Commit attribution and notifications.">
      {emails.isPending ? (
        <Skeleton className="h-16" />
      ) : emails.isError ? (
        <PanelError error={emails.error} />
      ) : (
        emails.data.map((entry) => (
          <div key={entry.email} className="flex items-center gap-2 text-sm">
            <Mail className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{entry.email}</span>
            {entry.primary ? <Badge>primary</Badge> : null}
            <Badge variant={entry.verified ? 'secondary' : 'outline'}>
              {entry.verified ? 'verified' : 'unverified'}
            </Badge>
            {entry.visibility ? <Badge variant="outline">{entry.visibility}</Badge> : null}
            {!entry.primary ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Delete email ${entry.email}`}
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
          label="Keep my email address private"
          description="Hide the primary email on your profile and use a no-reply address for web commits."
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
          aria-label="New email address"
        />
        <Button
          size="sm"
          disabled={!isValidEmail(draft) || add.isPending}
          onClick={() => add.mutate({ email: draft.trim() })}
        >
          <Plus className="size-3.5" /> Add email
        </Button>
      </div>
    </SettingsSection>
  );
}

function BlockedUsersSection({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const blocked = useQuery(trpc.integrations.githubBlockedUsers.queryOptions());
  const [draft, setDraft] = useState('');
  const block = useMutation(
    trpc.integrations.githubBlockUser.mutationOptions({
      onSuccess: () => {
        invalidate();
        setDraft('');
      },
      onError: githubErrorToast('Could not block user'),
    }),
  );
  const unblock = useMutation(
    trpc.integrations.githubUnblockUser.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not unblock user'),
    }),
  );
  return (
    <SettingsSection
      title="Blocked users"
      description="Blocked users cannot interact with your repositories or mention you."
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
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => navigate({ kind: 'profile', login: user.login })}
              >
                <UserChip user={user} />
              </button>
              <Button
                size="sm"
                variant="outline"
                disabled={unblock.isPending}
                onClick={() => unblock.mutate({ login: user.login })}
              >
                Unblock
              </Button>
            </div>
          ) : null,
        )
      ) : (
        <p className="text-sm text-muted-foreground">You have not blocked anyone.</p>
      )}
      <div className="flex items-center gap-1.5">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="username to block"
          className="h-7 w-48 text-xs"
          aria-label="Username to block"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={!/^[A-Za-z0-9-]{1,39}$/.test(draft.trim()) || block.isPending}
          onClick={() => block.mutate({ login: draft.trim() })}
        >
          Block user
        </Button>
      </div>
    </SettingsSection>
  );
}

function SponsorsSection({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const trpc = useTRPC();
  const sponsors = useQuery(trpc.integrations.githubSponsors.queryOptions());
  return (
    <SettingsSection
      title="Sponsors"
      description="Who you sponsor, who sponsors you, and whether your own listing is live."
    >
      {sponsors.isPending ? (
        <Skeleton className="h-16" />
      ) : sponsors.isError ? (
        <PanelError error={sponsors.error} />
      ) : (
        <>
          <p className="text-sm">
            Your sponsor listing is{' '}
            <Badge variant={sponsors.data.hasSponsorsListing ? 'secondary' : 'outline'}>
              {sponsors.data.hasSponsorsListing ? 'live' : 'not set up'}
            </Badge>{' '}
            <span className="text-muted-foreground">
              · {sponsors.data.sponsorsTotal} sponsor(s) · sponsoring{' '}
              {sponsors.data.sponsoringTotal}
            </span>
          </p>
          {sponsors.data.sponsoring.map((entry) => (
            <div key={entry.login} className="flex items-center gap-2 text-sm">
              <Heart className="size-4 shrink-0 text-muted-foreground" />
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => navigate({ kind: 'profile', login: entry.login })}
              >
                <UserChip user={{ login: entry.login, avatarUrl: entry.avatarUrl }} />
              </button>
              <span className="text-xs text-muted-foreground">
                {entry.tierName ? `${entry.tierName} · ` : ''}
                {formatSponsorTier(entry.monthlyPriceInDollars)}
                {entry.privacyLevel === 'PRIVATE' ? ' · private' : ''}
              </span>
            </div>
          ))}
          {sponsors.data.sponsors.length ? (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Your sponsors:</span>
              {sponsors.data.sponsors.map((user) =>
                user ? (
                  <button
                    key={user.login}
                    type="button"
                    onClick={() => navigate({ kind: 'profile', login: user.login })}
                  >
                    <UserChip user={user} />
                  </button>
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
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const accounts = useQuery(trpc.integrations.githubSocialAccounts.queryOptions());
  const [draft, setDraft] = useState('');
  const add = useMutation(
    trpc.integrations.githubAddSocialAccount.mutationOptions({
      onSuccess: () => {
        invalidate();
        setDraft('');
      },
      onError: githubErrorToast('Could not add social account'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteSocialAccount.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not remove social account'),
    }),
  );
  let draftValid = false;
  try {
    draftValid = new URL(draft.trim()).protocol.startsWith('http');
  } catch {
    draftValid = false;
  }
  return (
    <SettingsSection title="Social accounts" description="Links shown on your GitHub profile.">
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
              aria-label={`Remove ${account.url}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate({ url: account.url })}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">No social accounts linked.</p>
      )}
      <div className="flex items-center gap-1.5">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="https://…"
          className="h-7 w-64 text-xs"
          aria-label="Social account URL"
        />
        <Button
          size="sm"
          disabled={!draftValid || add.isPending}
          onClick={() => add.mutate({ url: draft.trim() })}
        >
          <Plus className="size-3.5" /> Add link
        </Button>
      </div>
    </SettingsSection>
  );
}

export function AccountSettings({ navigate }: { navigate: (route: GitHubRoute) => void }) {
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
        <p className="text-xs text-muted-foreground">
          Personal access tokens and sessions/security log have no user-token API on GitHub, so they
          cannot be managed here — Dockflow itself connects with a device-flow token you can revoke
          by disconnecting GitHub.
        </p>
      </div>
    </ScrollArea>
  );
}
