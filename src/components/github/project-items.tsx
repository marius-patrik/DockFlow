import { useMutation } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { fieldValueOf, type ProjectField, type ProjectItem } from '@/lib/github-projects';
import { useTRPC } from '@/lib/trpc';
import {
  githubErrorToast,
  LabelChips,
  selectClassName,
  UserChip,
  useInvalidateGitHub,
} from './shared';

/** Project item card + inline field editor (parity slice 11). */

type Navigate = (route: import('@/lib/github-route').GitHubRoute) => void;

function splitFullName(fullName: string): { owner: string; repo: string } | null {
  const [owner, repo] = fullName.trim().split('/');
  return owner && repo ? { owner, repo } : null;
}

export function ProjectFieldEditor({
  projectId,
  item,
  field,
}: {
  projectId: string;
  item: ProjectItem;
  field: ProjectField;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const value = fieldValueOf(item, field.id);
  const set = useMutation(
    trpc.integrations.githubSetProjectItemField.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(`Could not set ${field.name}`),
    }),
  );
  const base = { projectId, itemId: item.id, fieldId: field.id };
  if (field.dataType === 'SINGLE_SELECT') {
    return (
      <select
        aria-label={field.name}
        className={selectClassName}
        value={value?.optionId ?? ''}
        onChange={(event) =>
          set.mutate({
            ...base,
            value: event.target.value ? { singleSelectOptionId: event.target.value } : null,
          })
        }
      >
        <option value="">No value</option>
        {field.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    );
  }
  if (field.dataType === 'ITERATION') {
    return (
      <select
        aria-label={field.name}
        className={selectClassName}
        value={value?.iterationId ?? ''}
        onChange={(event) =>
          set.mutate({
            ...base,
            value: event.target.value ? { iterationId: event.target.value } : null,
          })
        }
      >
        <option value="">No value</option>
        {field.iterations.map((iteration) => (
          <option key={iteration.id} value={iteration.id}>
            {iteration.title}
          </option>
        ))}
      </select>
    );
  }
  if (field.dataType === 'TEXT' || field.dataType === 'NUMBER' || field.dataType === 'DATE') {
    return (
      <Input
        aria-label={field.name}
        className="h-7 w-32 text-xs"
        type={field.dataType === 'DATE' ? 'date' : field.dataType === 'NUMBER' ? 'number' : 'text'}
        key={value?.display ?? ''}
        defaultValue={value?.display ?? ''}
        onBlur={(event) => {
          const raw = event.target.value.trim();
          if (raw === (value?.display ?? '')) return;
          if (!raw) set.mutate({ ...base, value: null });
          else if (field.dataType === 'NUMBER')
            set.mutate({ ...base, value: { number: Number(raw) } });
          else if (field.dataType === 'DATE') set.mutate({ ...base, value: { date: raw } });
          else set.mutate({ ...base, value: { text: raw } });
        }}
      />
    );
  }
  return <span className="text-xs text-muted-foreground">{value?.display || '—'}</span>;
}

export function ProjectItemCard({
  projectId,
  item,
  groupField,
  navigate,
}: {
  projectId: string;
  item: ProjectItem;
  groupField: ProjectField | null;
  navigate: Navigate;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [convertRepo, setConvertRepo] = useState(item.content.repo ?? '');
  const archive = useMutation(
    trpc.integrations.githubArchiveProjectItem.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not archive item'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteProjectItem.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not remove item'),
    }),
  );
  const convert = useMutation(
    trpc.integrations.githubConvertProjectDraft.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: 'Draft converted to issue' });
      },
      onError: githubErrorToast('Could not convert draft'),
    }),
  );
  const open = () => {
    if (item.content.repo && item.content.number && item.content.kind !== 'draft') {
      navigate({
        kind: item.content.kind === 'pull' ? 'pull' : 'issue',
        repo: item.content.repo,
        number: item.content.number,
      });
    }
  };
  return (
    <article className="grid min-w-0 gap-1.5 rounded-md border border-border bg-background px-2.5 py-2">
      <button
        type="button"
        className="min-w-0 text-left text-sm font-medium hover:underline disabled:no-underline"
        disabled={item.content.kind === 'draft' || item.content.kind === 'redacted'}
        onClick={open}
      >
        {item.content.title}
      </button>
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
        <Badge variant="secondary" className="text-[10px]">
          {item.content.kind}
          {item.content.number ? ` #${item.content.number}` : ''}
        </Badge>
        {item.content.repo ? <span className="truncate">{item.content.repo}</span> : null}
        {item.content.state ? <span>{item.content.state}</span> : null}
        {item.isArchived ? <Badge variant="outline">archived</Badge> : null}
        <LabelChips labels={item.content.labels} />
        {item.content.assignees.map((assignee) => (
          <UserChip key={assignee.login} user={assignee} />
        ))}
      </div>
      {item.content.kind === 'draft' && item.content.body ? (
        <p className="line-clamp-3 text-xs text-muted-foreground">{item.content.body}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-1">
        {groupField ? (
          <ProjectFieldEditor projectId={projectId} item={item} field={groupField} />
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5 text-xs"
          onClick={() => archive.mutate({ projectId, itemId: item.id, archived: !item.isArchived })}
        >
          {item.isArchived ? (
            <ArchiveRestore className="size-3.5" />
          ) : (
            <Archive className="size-3.5" />
          )}
          {item.isArchived ? 'Unarchive' : 'Archive'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5 text-xs text-destructive"
          onClick={() => remove.mutate({ projectId, itemId: item.id })}
        >
          <Trash2 className="size-3.5" /> Remove
        </Button>
      </div>
      {item.content.kind === 'draft' ? (
        <form
          className="flex gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const repository = splitFullName(convertRepo);
            if (repository) convert.mutate({ itemId: item.id, repository });
          }}
        >
          <Input
            className="h-7 min-w-0 flex-1 text-xs"
            placeholder="owner/repository to convert into"
            value={convertRepo}
            onChange={(event) => setConvertRepo(event.target.value)}
          />
          <Button size="sm" variant="outline" className="h-7 text-xs" type="submit">
            Convert to issue
          </Button>
        </form>
      ) : null}
    </article>
  );
}
