import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Input } from '@dockflow/lib/components/ui/input';
import type { ProjectField, ProjectItem } from '@dockflow/lib/github-projects';
import { fieldValueOf } from '@dockflow/lib/github-projects';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from './github-error-toast';
import { selectClassName } from './shared';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function ProjectFieldEditor({
  projectId,
  item,
  field,
}: {
  projectId: string;
  item: ProjectItem;
  field: ProjectField;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const value = fieldValueOf(item, field.id);
  const set = useMutation(
    trpc.integrations.githubSetProjectItemField.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(
        t('repository.projectsPage.couldNotSetField', { field: field.name }),
      ),
    }),
  );
  const base = { projectId, itemId: item.id, fieldId: field.id };
  if (field.dataType === 'SINGLE_SELECT') {
    return (
      <ChoiceSelect
        aria-label={field.name}
        className={selectClassName}
        value={value?.optionId ?? ''}
        onValueChange={(event) =>
          set.mutate({
            ...base,
            value: event ? { singleSelectOptionId: event } : null,
          })
        }
      >
        <option value="">{t('repository.projectsPage.noValue')}</option>
        {field.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </ChoiceSelect>
    );
  }
  if (field.dataType === 'ITERATION') {
    return (
      <ChoiceSelect
        aria-label={field.name}
        className={selectClassName}
        value={value?.iterationId ?? ''}
        onValueChange={(event) =>
          set.mutate({
            ...base,
            value: event ? { iterationId: event } : null,
          })
        }
      >
        <option value="">{t('repository.projectsPage.noValue')}</option>
        {field.iterations.map((iteration) => (
          <option key={iteration.id} value={iteration.id}>
            {iteration.title}
          </option>
        ))}
      </ChoiceSelect>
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
