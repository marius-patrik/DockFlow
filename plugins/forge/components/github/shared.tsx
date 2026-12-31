import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Avatar, AvatarFallback, AvatarImage } from '@dockflow/lib/components/ui/avatar';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Label } from '@dockflow/lib/components/ui/label';
import { Switch } from '@dockflow/lib/components/ui/switch';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { formatFileSize } from '@dockflow/lib/date-time/format-file-size';
import { formatRelativeTime } from '@dockflow/lib/date-time/format-relative-time';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';
import { useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { useCallback, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  parseSavedReplies,
  removeSavedReply,
  type SavedReply,
  upsertSavedReply,
} from '../../functions/github-issue-relations';
import { getForgeHost } from '../forge-host/get-forge-host';

export interface GitHubUserRef {
  login: string;
  avatarUrl: string;
}

export function splitRepo(fullName: string): { owner: string; repo: string } {
  const [owner = '', repo = ''] = fullName.split('/');
  return { owner, repo };
}

/** Localised relative time (UX phase 19); prefer <RelativeTime> where a tooltip fits. */
export function relativeTime(iso: string | null | undefined): string {
  return formatRelativeTime(iso, getShellHost().language() ?? 'en');
}

export function UserChip({ user, className }: { user: GitHubUserRef | null; className?: string }) {
  const { t } = useTranslation();
  if (!user) return <span className={className}>{t('repository.unknownUser')}</span>;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1', className)}>
      <Avatar className="size-4 rounded-full">
        <AvatarImage src={user.avatarUrl} alt="" />
        <AvatarFallback className="text-(length:calc(var(--text-micro)*8/9))">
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
          className="px-1.5 text-mini"
          style={{ borderColor: `#${label.color}`, color: `#${label.color}` }}
        >
          {label.name}
        </Badge>
      ))}
    </span>
  );
}

export function StateBadge({ state, draft }: { state: string; draft?: boolean }) {
  const { t } = useTranslation();
  if (draft) return <Badge variant="secondary">{t('repository.stateDraft')}</Badge>;
  const label =
    state === 'open'
      ? t('repository.stateOpen')
      : state === 'closed'
        ? t('repository.stateClosed')
        : state === 'merged'
          ? t('repository.stateMerged')
          : state;
  return (
    <Badge
      variant="outline"
      className={cn(
        state === 'open' && 'border-success/50 text-success',
        state === 'closed' && 'border-destructive/50 text-destructive',
        state === 'merged' && 'border-(--terminal-magenta)/50 text-(--terminal-magenta)',
      )}
    >
      {label}
    </Badge>
  );
}

/** Rendered markdown body; link clicks are intercepted by the panel. */
export function MarkdownBody({ text, empty }: { text: string; empty?: string }) {
  const { t } = useTranslation();
  const Markdown = getForgeHost().markdown;
  if (!text.trim())
    return (
      <p className="text-sm text-muted-foreground italic">
        {empty ?? t('repository.noDescription')}
      </p>
    );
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
  const { t } = useTranslation();
  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
        <UserChip user={author} />
        <span>{t('repository.commented', { time: relativeTime(createdAt) })}</span>
      </div>
      <div className="px-3 py-2">
        <MarkdownBody text={body} empty={t('repository.emptyComment')} />
      </div>
    </div>
  );
}

/** Saved replies persist locally; GitHub exposes no saved-replies API. */
export const SAVED_REPLIES_KEY = 'dockflow-github-saved-replies-v1';

export function CommentComposer({
  pending,
  onSubmit,
  placeholder,
}: {
  pending: boolean;
  onSubmit: (body: string) => void;
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const bodyId = useId();
  const [body, setBody] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [savedReplies, setSavedReplies] = useState<SavedReply[]>(() =>
    parseSavedReplies(readScopedMirror(SAVED_REPLIES_KEY)),
  );
  const [selectedReply, setSelectedReply] = useState('');
  const persistReplies = (next: SavedReply[]) => {
    setSavedReplies(next);
    writeScopedMirror(SAVED_REPLIES_KEY, JSON.stringify(next));
  };
  const errors = submitted
    ? validateRequiredText(
        [{ fieldId: bodyId, label: t('repository.comment'), value: body }],
        t('formFieldRequired'),
      )
    : [];
  const requireBody = (): boolean => {
    setSubmitted(true);
    const first = firstFormErrorFieldId(
      validateRequiredText(
        [{ fieldId: bodyId, label: t('repository.comment'), value: body }],
        t('formFieldRequired'),
      ),
    );
    if (first) {
      focusFormField(first);
      return false;
    }
    return true;
  };
  const submitComment = () => {
    if (!requireBody()) return;
    onSubmit(body.trim());
    setBody('');
    setSubmitted(false);
  };
  return (
    <div className="grid gap-2">
      <FormErrorSummary errors={errors} />
      <div className="grid gap-1">
        <Label htmlFor={bodyId} className="text-xs">
          {t('repository.comment')}
          <RequiredMark />
        </Label>
        <Textarea
          id={bodyId}
          aria-required
          aria-invalid={errors[0] ? true : undefined}
          aria-describedby={errors[0] ? `${bodyId}-error` : undefined}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') submitComment();
          }}
          placeholder={placeholder ?? t('repository.commentPlaceholder')}
          rows={4}
          className="min-w-0"
        />
        {errors[0] ? (
          <p id={`${bodyId}-error`} className="text-xs text-destructive">
            {errors[0].message}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ChoiceSelect
          className={selectClassName}
          value={selectedReply}
          onValueChange={(event) => setSelectedReply(event)}
          aria-label={t('repository.savedReplies')}
        >
          <option value="">{t('repository.savedRepliesPlaceholder')}</option>
          {savedReplies.map((reply) => (
            <option key={reply.id} value={reply.id}>
              {reply.name}
            </option>
          ))}
        </ChoiceSelect>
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
          {t('repository.insert')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7"
          onClick={() => {
            if (!requireBody()) return;
            const name = (body.trim().split('\n')[0] ?? '').slice(0, 60);
            persistReplies(
              upsertSavedReply(savedReplies, {
                id: crypto.randomUUID(),
                name,
                body: body.trim(),
              }),
            );
            toast.add({ title: t('repository.savedReplyStored') });
          }}
        >
          {t('repository.saveDraftAsReply')}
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
          {t('repository.deleteReply')}
        </Button>
        <span className="text-caption text-muted-foreground">
          {t('repository.savedRepliesNote')}
        </span>
      </div>
      <div className="flex justify-end">
        <Button size="sm" disabled={pending} onClick={submitComment}>
          {pending ? t('repository.posting') : t('repository.comment')}
        </Button>
      </div>
    </div>
  );
}

export const selectClassName =
  'h-7 rounded-md border border-input bg-background px-1.5 text-xs text-foreground';

/** Refetch every GitHub query after a mutation (one cache namespace). */
export function useInvalidateGitHub(): () => void {
  const trpc = getForgeHost().useForgeApi();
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
        <Button
          variant="secondary"
          size="sm"
          key={option}
          type="button"
          data-highlight-active={value === option || undefined}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            'rounded-md px-2 py-1 text-xs hover:bg-accent',
            value === option ? 'font-medium' : 'text-muted-foreground',
          )}
        >
          {label}
        </Button>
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

/** Localised human byte size for artifacts/assets/caches (UX phase 19). */
export function formatBytes(bytes: number): string {
  return formatFileSize(bytes, getShellHost().language() ?? 'en');
}

/** Titled settings section card (repository admin surfaces). */
export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string | undefined;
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
  description?: string | undefined;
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
