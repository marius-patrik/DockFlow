import { useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { useCallback, useState } from 'react';
import { Markdown } from '@/components/chat/markdown';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  parseSavedReplies,
  removeSavedReply,
  type SavedReply,
  upsertSavedReply,
} from '@/lib/github-issue-relations';
import { useTRPC } from '@/lib/trpc';

export interface GitHubUserRef {
  login: string;
  avatarUrl: string;
}

export function splitRepo(fullName: string): { owner: string; repo: string } {
  const [owner = '', repo = ''] = fullName.split('/');
  return { owner, repo };
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function UserChip({ user, className }: { user: GitHubUserRef | null; className?: string }) {
  if (!user) return <span className={className}>unknown</span>;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1', className)}>
      <Avatar className="size-4 rounded-full">
        <AvatarImage src={user.avatarUrl} alt="" />
        <AvatarFallback className="text-[8px]">
          {user.login.slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <span className="truncate font-medium">{user.login}</span>
    </span>
  );
}

export function LabelChips({ labels }: { labels: Array<{ name: string; color: string }> }) {
  if (!labels.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {labels.map((label) => (
        <Badge
          key={label.name}
          variant="outline"
          className="px-1.5 text-[10px]"
          style={{ borderColor: `#${label.color}`, color: `#${label.color}` }}
        >
          {label.name}
        </Badge>
      ))}
    </span>
  );
}

export function StateBadge({ state, draft }: { state: string; draft?: boolean }) {
  if (draft) return <Badge variant="secondary">draft</Badge>;
  return (
    <Badge
      variant="outline"
      className={cn(
        state === 'open' && 'border-success/50 text-success',
        state === 'closed' && 'border-destructive/50 text-destructive',
        state === 'merged' && 'border-(--terminal-magenta)/50 text-(--terminal-magenta)',
      )}
    >
      {state}
    </Badge>
  );
}

/** Rendered markdown body; link clicks are intercepted by the panel. */
export function MarkdownBody({ text, empty }: { text: string; empty?: string }) {
  if (!text.trim())
    return <p className="text-sm text-muted-foreground italic">{empty ?? 'No description.'}</p>;
  return (
    <div className="min-w-0 text-sm break-words [&_img]:max-w-full">
      <Markdown text={text} />
    </div>
  );
}

export function CommentCard({
  author,
  createdAt,
  body,
}: {
  author: GitHubUserRef | null;
  createdAt: string;
  body: string;
}) {
  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
        <UserChip user={author} />
        <span>commented {relativeTime(createdAt)}</span>
      </div>
      <div className="px-3 py-2">
        <MarkdownBody text={body} empty="Empty comment." />
      </div>
    </div>
  );
}

/** Saved replies persist locally; GitHub exposes no saved-replies API. */
const SAVED_REPLIES_KEY = 'dockflow-github-saved-replies-v1';

export function CommentComposer({
  pending,
  onSubmit,
  placeholder = 'Write a comment… (markdown supported)',
}: {
  pending: boolean;
  onSubmit: (body: string) => void;
  placeholder?: string;
}) {
  const [body, setBody] = useState('');
  const [savedReplies, setSavedReplies] = useState<SavedReply[]>(() =>
    parseSavedReplies(localStorage.getItem(SAVED_REPLIES_KEY)),
  );
  const [selectedReply, setSelectedReply] = useState('');
  const persistReplies = (next: SavedReply[]) => {
    setSavedReplies(next);
    localStorage.setItem(SAVED_REPLIES_KEY, JSON.stringify(next));
  };
  return (
    <div className="grid gap-2">
      <Textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={placeholder}
        rows={4}
        className="min-w-0"
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={selectClassName}
          value={selectedReply}
          onChange={(event) => setSelectedReply(event.target.value)}
          aria-label="Saved replies"
        >
          <option value="">Saved replies…</option>
          {savedReplies.map((reply) => (
            <option key={reply.id} value={reply.id}>
              {reply.name}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="ghost"
          className="h-7"
          disabled={!selectedReply}
          onClick={() => {
            const reply = savedReplies.find((item) => item.id === selectedReply);
            if (reply)
              setBody((current) => (current.trim() ? `${current}\n\n${reply.body}` : reply.body));
          }}
        >
          Insert
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7"
          disabled={!body.trim()}
          onClick={() => {
            const name = body.trim().split('\n')[0].slice(0, 60);
            persistReplies(
              upsertSavedReply(savedReplies, {
                id: crypto.randomUUID(),
                name,
                body: body.trim(),
              }),
            );
            toast.add({ title: 'Saved reply stored locally' });
          }}
        >
          Save draft as reply
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7"
          disabled={!selectedReply}
          onClick={() => {
            persistReplies(removeSavedReply(savedReplies, selectedReply));
            setSelectedReply('');
          }}
        >
          Delete reply
        </Button>
        <span className="text-[11px] text-muted-foreground">
          Saved replies live in this browser (GitHub has no saved-replies API).
        </span>
      </div>
      <div className="flex justify-end">
        <Button
          size="sm"
          disabled={pending || !body.trim()}
          onClick={() => {
            onSubmit(body.trim());
            setBody('');
          }}
        >
          {pending ? 'Posting…' : 'Comment'}
        </Button>
      </div>
    </div>
  );
}

export const selectClassName =
  'h-7 rounded-md border border-input bg-background px-1.5 text-xs text-foreground';

/** Refetch every GitHub query after a mutation (one cache namespace). */
export function useInvalidateGitHub(): () => void {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useCallback(
    () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
    [queryClient, trpc],
  );
}

/** Standard mutation error toast: `onError: githubErrorToast('Could not …')`. */
export function githubErrorToast(title: string): (error: { message: string }) => void {
  return (error) => toast.add({ title, description: error.message });
}

/** Segmented toggle used for list filters (own/starred, alert kinds, …). */
export function ToggleChips<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<[T, string]>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <fieldset className="flex flex-wrap items-center gap-1" aria-label={ariaLabel}>
      {options.map(([option, label]) => (
        <button
          key={option}
          type="button"
          data-highlight-active={value === option || undefined}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            'rounded-md px-2 py-1 text-xs hover:bg-accent',
            value === option
              ? 'bg-accent font-medium text-accent-foreground'
              : 'text-muted-foreground',
          )}
        >
          {label}
        </button>
      ))}
    </fieldset>
  );
}

/** Save a base64 payload (artifact/asset download) as a local file. */
export function saveBase64Download(filename: string, dataBase64: string): void {
  const binary = atob(dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes]));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Human byte size for artifacts/assets/caches. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KiB', 'MiB', 'GiB'];
  let value = bytes / 1024;
  let unit = units[0];
  for (let i = 1; i < units.length && value >= 1024; i++) {
    value /= 1024;
    unit = units[i];
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${unit}`;
}

/** Titled settings section card (repository admin surfaces). */
export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-md border border-border">
      <header className="border-b border-border bg-muted/40 px-3 py-2">
        <h3 className="text-sm font-medium">{title}</h3>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      </header>
      <div className="grid gap-2 px-3 py-2">{children}</div>
    </section>
  );
}

/** Label + switch row; the switch fires the mutation immediately. */
export function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm">{label}</p>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      </div>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}
