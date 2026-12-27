import { useMutation, useQuery } from '@tanstack/react-query';
import { KanbanSquare, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  boardGroupField,
  filterProjectItems,
  groupItemsBySingleSelect,
  parseSingleSelectOptions,
  projectProgress,
  roadmapBuckets,
  roadmapField,
} from '@/lib/github-projects';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { ProjectFieldEditor, ProjectItemCard } from './project-items';

export { ProjectList } from './project-list';

import {
  githubErrorToast,
  MarkdownBody,
  relativeTime,
  selectClassName,
  ToggleChips,
  UserChip,
  useInvalidateGitHub,
} from './shared';

/**
 * GitHub Projects (ProjectV2) surfaces (parity slice 11): list for
 * viewer/owner/repo scopes and a detail with board/table/roadmap
 * layouts rendered from the project's own views, field management,
 * item add/edit/archive, workflows and status updates. Views and
 * workflows are read-only in GitHub's GraphQL API (workflow delete
 * excepted) — stated in the UI, not faked.
 */

type Navigate = (route: GitHubRoute) => void;
type Layout = 'board' | 'table' | 'roadmap';

function splitFullName(fullName: string): { owner: string; repo: string } | null {
  const [owner, repo] = fullName.trim().split('/');
  return owner && repo ? { owner, repo } : null;
}

function projectColumnLabel(t: (key: string) => string, label: string): string {
  if (label === 'Items') return t('repository.projectsPage.columnItems');
  if (label === 'No value') return t('repository.projectsPage.noValue');
  if (label === 'No date') return t('repository.projectsPage.columnNoDate');
  return label;
}

function projectFieldTypeLabel(t: (key: string) => string, dataType: string): string {
  const suffix = dataType
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  const key = `repository.projectsPage.type${suffix}`;
  const label = t(key);
  return label === key ? dataType.toLowerCase().replace('_', ' ') : label;
}

function projectStatusLabel(t: (key: string) => string, status: string): string {
  const suffix = status
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  const key = `repository.projectsPage.status${suffix}`;
  const label = t(key);
  return label === key ? status : label;
}

export function ProjectDetail({
  id,
  owner,
  number,
  navigate,
}: {
  id?: string | undefined;
  owner?: string | undefined;
  number?: number | undefined;
  navigate: Navigate;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const resolved = useQuery({
    ...trpc.integrations.githubProjects.queryOptions({
      scope: 'owner',
      owner,
      query: '',
      state: 'ALL',
    }),
    enabled: !id && Boolean(owner && number),
  });
  const projectId = id ?? resolved.data?.projects.find((project) => project.number === number)?.id;
  const [archived, setArchived] = useState(false);
  const [layout, setLayout] = useState<Layout>('board');
  const [groupFieldId, setGroupFieldId] = useState('');
  const [filter, setFilter] = useState('');
  const detail = useQuery({
    ...trpc.integrations.githubProject.queryOptions({ projectId: projectId ?? '', archived }),
    enabled: Boolean(projectId),
  });

  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [addRepo, setAddRepo] = useState('');
  const [addNumber, setAddNumber] = useState('');
  const [addKind, setAddKind] = useState<'issue' | 'pull'>('issue');
  const [editTitle, setEditTitle] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState('');
  const [linkRepo, setLinkRepo] = useState('');
  const [statusBody, setStatusBody] = useState('');
  const [statusKind, setStatusKind] = useState<
    'ON_TRACK' | 'AT_RISK' | 'OFF_TRACK' | 'COMPLETE' | 'INACTIVE'
  >('ON_TRACK');
  const [fieldName, setFieldName] = useState('');
  const [fieldType, setFieldType] = useState<
    'TEXT' | 'NUMBER' | 'DATE' | 'SINGLE_SELECT' | 'ITERATION'
  >('TEXT');
  const [fieldOptions, setFieldOptions] = useState(t('repository.projectsPage.defaultOptions'));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renameValues, setRenameValues] = useState<Record<string, string>>({});

  const addDraft = useMutation(
    trpc.integrations.githubAddProjectDraft.mutationOptions({
      onSuccess: () => {
        invalidate();
        setDraftTitle('');
        setDraftBody('');
      },
      onError: githubErrorToast(t('repository.projectsPage.addDraftFailed')),
    }),
  );
  const addItem = useMutation(
    trpc.integrations.githubAddProjectItem.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.projectsPage.addItemFailed')),
    }),
  );
  const updateProject = useMutation(
    trpc.integrations.githubUpdateProject.mutationOptions({
      onSuccess: () => {
        invalidate();
        setEditTitle(null);
        toast.add({ title: t('repository.projectsPage.updatedToast') });
      },
      onError: githubErrorToast(t('repository.projectsPage.updateFailed')),
    }),
  );
  const deleteProject = useMutation(
    trpc.integrations.githubDeleteProject.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: t('repository.projectsPage.deletedToast') });
        navigate({ kind: 'projects' });
      },
      onError: githubErrorToast(t('repository.projectsPage.deleteFailed')),
    }),
  );
  const copyProject = useMutation(
    trpc.integrations.githubCopyProject.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.projectsPage.copyFailed')),
    }),
  );
  const createField = useMutation(
    trpc.integrations.githubCreateProjectField.mutationOptions({
      onSuccess: () => {
        invalidate();
        setFieldName('');
      },
      onError: githubErrorToast(t('repository.projectsPage.createFieldFailed')),
    }),
  );
  const deleteField = useMutation(
    trpc.integrations.githubDeleteProjectField.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.projectsPage.deleteFieldFailed')),
    }),
  );
  const renameField = useMutation(
    trpc.integrations.githubUpdateProjectField.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.projectsPage.renameFieldFailed')),
    }),
  );
  const linkRepository = useMutation(
    trpc.integrations.githubLinkProjectRepository.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.projectsPage.linkFailed')),
    }),
  );
  const deleteWorkflow = useMutation(
    trpc.integrations.githubDeleteProjectWorkflow.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.projectsPage.deleteWorkflowFailed')),
    }),
  );
  const createStatus = useMutation(
    trpc.integrations.githubCreateProjectStatusUpdate.mutationOptions({
      onSuccess: () => {
        invalidate();
        setStatusBody('');
      },
      onError: githubErrorToast(t('repository.projectsPage.postStatusFailed')),
    }),
  );
  const deleteStatus = useMutation(
    trpc.integrations.githubDeleteProjectStatusUpdate.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.projectsPage.deleteStatusFailed')),
    }),
  );

  const data = detail.data;
  const groupField = useMemo(() => {
    if (!data) return null;
    return data.fields.find((field) => field.id === groupFieldId) ?? boardGroupField(data.fields);
  }, [data, groupFieldId]);
  const items = useMemo(() => (data ? filterProjectItems(data.items, filter) : []), [data, filter]);

  if (!projectId) {
    return resolved.isPending ? (
      <div className="grid gap-2 p-3">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
    ) : (
      <PanelError
        title={t('repository.projectsPage.notFound')}
        error={
          resolved.error ??
          new Error(t('repository.projectsPage.notFoundDetail', { number, owner }))
        }
      />
    );
  }
  if (detail.isPending)
    return (
      <div className="grid gap-2 p-3">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  if (detail.isError || !data)
    return <PanelError title={t('repository.projectsPage.couldNotLoad')} error={detail.error} />;

  const { project, fields, views, workflows, repositories, statusUpdates } = data;
  const progress = projectProgress(data.items, boardGroupField(fields));
  const editableFields = fields.filter((field) =>
    ['TEXT', 'NUMBER', 'DATE', 'SINGLE_SELECT', 'ITERATION'].includes(field.dataType),
  );
  const columns =
    layout === 'roadmap'
      ? roadmapBuckets(items, roadmapField(fields))
      : groupItemsBySingleSelect(items, groupField);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="grid gap-1.5 border-b border-border px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <KanbanSquare className="size-4 text-muted-foreground" />
          <h2 className="min-w-0 truncate text-base font-semibold">{project.title}</h2>
          <Badge variant="secondary">#{project.number}</Badge>
          {project.closed ? (
            <Badge variant="outline">{t('repository.projectsPage.closedBadge')}</Badge>
          ) : null}
          {project.public ? (
            <Badge variant="outline">{t('repository.projectsPage.publicBadge')}</Badge>
          ) : null}
          <span className="text-xs text-muted-foreground">
            {project.ownerLogin} ·
            {t('repository.projectsPage.progress', {
              done: progress.done,
              total: progress.total,
              percent: progress.percent,
            })}
            {data.itemTotal > data.items.length
              ? ` · ${t('repository.projectsPage.showing', { shown: data.items.length, total: data.itemTotal })}`
              : ''}
          </span>
          <span className="ml-auto flex gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() =>
                copyProject.mutate({
                  projectId,
                  title: t('repository.projectsPage.copySuffix', { title: project.title }),
                  includeDraftIssues: false,
                })
              }
            >
              {t('repository.projectsPage.copy')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => updateProject.mutate({ projectId, closed: !project.closed })}
            >
              {project.closed
                ? t('repository.projectsPage.reopen')
                : t('repository.projectsPage.close')}
            </Button>
            {confirmDelete ? (
              <Button
                size="sm"
                variant="destructive"
                className="h-7 text-xs"
                onClick={() => deleteProject.mutate({ projectId })}
              >
                {t('repository.projectsPage.confirmDelete')}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                {t('repository.projectsPage.delete')}
              </Button>
            )}
          </span>
        </div>
        {project.shortDescription ? (
          <p className="text-sm text-muted-foreground">{project.shortDescription}</p>
        ) : null}
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-success" style={{ width: `${progress.percent}%` }} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleChips
            ariaLabel={t('repository.projectsPage.layoutAria')}
            value={layout}
            onChange={setLayout}
            options={[
              ['board', t('repository.projectsPage.layoutBoard')],
              ['table', t('repository.projectsPage.layoutTable')],
              ['roadmap', t('repository.projectsPage.layoutRoadmap')],
            ]}
          />
          {views.map((view) => (
            <button
              key={view.id}
              type="button"
              className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent"
              aria-label={
                view.filter
                  ? t('repository.projectsPage.viewTitleFilter', {
                      layout: view.layout,
                      filter: view.filter,
                    })
                  : view.layout
              }
              onClick={() => {
                setLayout(
                  view.layout === 'BOARD_LAYOUT'
                    ? 'board'
                    : view.layout === 'ROADMAP_LAYOUT'
                      ? 'roadmap'
                      : 'table',
                );
                if (view.groupByFieldIds[0]) setGroupFieldId(view.groupByFieldIds[0]);
              }}
            >
              {view.name}
            </button>
          ))}
          {layout === 'board' ? (
            <select
              aria-label={t('repository.projectsPage.groupByAria')}
              className={selectClassName}
              value={groupField?.id ?? ''}
              onChange={(event) => setGroupFieldId(event.target.value)}
            >
              {fields
                .filter((field) => field.dataType === 'SINGLE_SELECT')
                .map((field) => (
                  <option key={field.id} value={field.id}>
                    {t('repository.projectsPage.groupBy', { field: field.name })}
                  </option>
                ))}
            </select>
          ) : null}
          <Input
            className="h-7 w-48 text-xs"
            placeholder={t('repository.projectsPage.filterPlaceholder')}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={archived}
              onChange={(event) => setArchived(event.target.checked)}
            />
            {t('repository.projectsPage.includeArchived')}
          </label>
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="grid gap-3 p-3">
          {layout === 'table' ? (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5 font-medium">
                      {t('repository.projectsPage.tableTitle')}
                    </th>
                    {editableFields.map((field) => (
                      <th key={field.id} className="px-2 py-1.5 font-medium">
                        {field.name}
                      </th>
                    ))}
                    <th className="px-2 py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-t border-border align-top">
                      <td className="max-w-72 px-2 py-1.5">
                        <span className="font-medium">{item.content.title}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          {item.content.kind === 'draft'
                            ? t('repository.projectsPage.kindDraft')
                            : item.content.kind === 'pull'
                              ? t('repository.projectsPage.kindPull')
                              : item.content.kind === 'redacted'
                                ? t('repository.projectsPage.kindRedacted')
                                : t('repository.projectsPage.kindIssue')}
                          {item.content.number ? ` #${item.content.number}` : ''}
                          {item.content.repo ? ` · ${item.content.repo}` : ''}
                          {item.isArchived
                            ? ` · ${t('repository.projectsPage.archivedBadge')}`
                            : ''}
                        </span>
                      </td>
                      {editableFields.map((field) => (
                        <td key={field.id} className="px-2 py-1.5">
                          <ProjectFieldEditor projectId={projectId} item={item} field={field} />
                        </td>
                      ))}
                      <td className="px-2 py-1.5">
                        <ProjectItemCard
                          projectId={projectId}
                          item={item}
                          groupField={null}
                          navigate={navigate}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {items.length === 0 ? (
                <p className="px-3 py-3 text-sm text-muted-foreground">
                  {t('repository.projectsPage.noItemsMatch')}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="flex min-w-0 gap-3 overflow-x-auto pb-1">
              {columns.map((column) => (
                <section
                  key={column.key || column.label}
                  className="grid w-72 shrink-0 content-start gap-2 rounded-md bg-muted/30 p-2"
                >
                  <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
                    {projectColumnLabel(t, column.label)}
                    <Badge variant="secondary" className="text-[10px]">
                      {column.items.length}
                    </Badge>
                  </h3>
                  {column.items.map((item) => (
                    <ProjectItemCard
                      key={item.id}
                      projectId={projectId}
                      item={item}
                      groupField={layout === 'board' ? groupField : null}
                      navigate={navigate}
                    />
                  ))}
                  {column.items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {t('repository.projectsPage.noItems')}
                    </p>
                  ) : null}
                </section>
              ))}
            </div>
          )}

          <details className="rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              {t('repository.projectsPage.addItems')}
            </summary>
            <div className="mt-2 grid gap-3 lg:grid-cols-2">
              <form
                className="grid gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (draftTitle.trim())
                    addDraft.mutate({ projectId, title: draftTitle.trim(), body: draftBody });
                }}
              >
                <Input
                  className="h-8 text-sm"
                  placeholder={t('repository.projectsPage.draftTitlePlaceholder')}
                  value={draftTitle}
                  onChange={(event) => setDraftTitle(event.target.value)}
                />
                <Textarea
                  rows={3}
                  placeholder={t('repository.projectsPage.draftBodyPlaceholder')}
                  value={draftBody}
                  onChange={(event) => setDraftBody(event.target.value)}
                />
                <Button size="sm" type="submit" className="justify-self-start">
                  {t('repository.projectsPage.addDraft')}
                </Button>
              </form>
              <form
                className="grid content-start gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  const repository = splitFullName(addRepo);
                  const number = Number(addNumber);
                  if (repository && Number.isInteger(number) && number > 0)
                    addItem.mutate({ projectId, repository, number, kind: addKind });
                }}
              >
                <div className="flex flex-wrap gap-1.5">
                  <Input
                    className="h-8 w-52 text-sm"
                    placeholder={t('repository.projectsPage.repoPlaceholder')}
                    value={addRepo}
                    onChange={(event) => setAddRepo(event.target.value)}
                  />
                  <Input
                    className="h-8 w-24 text-sm"
                    placeholder={t('repository.projectsPage.numberPlaceholder')}
                    inputMode="numeric"
                    value={addNumber}
                    onChange={(event) => setAddNumber(event.target.value)}
                  />
                  <select
                    aria-label={t('repository.projectsPage.itemKindAria')}
                    className={selectClassName}
                    value={addKind}
                    onChange={(event) => setAddKind(event.target.value as 'issue' | 'pull')}
                  >
                    <option value="issue">{t('repository.projectsPage.kindIssue')}</option>
                    <option value="pull">{t('repository.projectsPage.kindPull')}</option>
                  </select>
                </div>
                <Button size="sm" type="submit" className="justify-self-start">
                  {t('repository.projectsPage.addIssuePr')}
                </Button>
              </form>
            </div>
          </details>

          <details className="rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              {t('repository.projectsPage.fieldsCount', { count: fields.length })}
            </summary>
            <div className="mt-2 grid gap-1.5">
              {fields.map((field) => (
                <div key={field.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <Input
                    className="h-7 w-40 text-sm font-medium"
                    aria-label={t('repository.projectsPage.renameFieldAria', { field: field.name })}
                    value={renameValues[field.id] ?? field.name}
                    onChange={(event) =>
                      setRenameValues((values) => ({ ...values, [field.id]: event.target.value }))
                    }
                  />
                  <Badge variant="secondary" className="text-[10px]">
                    {projectFieldTypeLabel(t, field.dataType)}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {field.options.map((option) => option.name).join(' · ')}
                    {field.iterations.map((iteration) => iteration.title).join(' · ')}
                  </span>
                  <span className="ml-auto flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => {
                        const name = (renameValues[field.id] ?? field.name).trim();
                        if (name && name !== field.name)
                          renameField.mutate({ fieldId: field.id, name });
                      }}
                    >
                      {t('repository.projectsPage.rename')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-destructive"
                      onClick={() => deleteField.mutate({ fieldId: field.id })}
                    >
                      {t('repository.projectsPage.delete')}
                    </Button>
                  </span>
                </div>
              ))}
              <form
                className="mt-1 flex flex-wrap items-start gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!fieldName.trim()) return;
                  createField.mutate({
                    projectId,
                    name: fieldName.trim(),
                    dataType: fieldType,
                    options:
                      fieldType === 'SINGLE_SELECT' ? parseSingleSelectOptions(fieldOptions) : [],
                  });
                }}
              >
                <Input
                  className="h-8 w-44 text-sm"
                  placeholder={t('repository.projectsPage.newFieldPlaceholder')}
                  value={fieldName}
                  onChange={(event) => setFieldName(event.target.value)}
                />
                <select
                  aria-label={t('repository.projectsPage.fieldTypeAria')}
                  className={selectClassName}
                  value={fieldType}
                  onChange={(event) => setFieldType(event.target.value as typeof fieldType)}
                >
                  <option value="TEXT">{t('repository.projectsPage.typeText')}</option>
                  <option value="NUMBER">{t('repository.projectsPage.typeNumber')}</option>
                  <option value="DATE">{t('repository.projectsPage.typeDate')}</option>
                  <option value="SINGLE_SELECT">
                    {t('repository.projectsPage.typeSingleSelect')}
                  </option>
                  <option value="ITERATION">{t('repository.projectsPage.typeIteration')}</option>
                </select>
                {fieldType === 'SINGLE_SELECT' ? (
                  <Textarea
                    className="w-56 text-sm"
                    rows={3}
                    aria-label={t('repository.projectsPage.optionsAria')}
                    value={fieldOptions}
                    onChange={(event) => setFieldOptions(event.target.value)}
                  />
                ) : null}
                <Button size="sm" type="submit">
                  <Plus className="size-3.5" /> {t('repository.projectsPage.addField')}
                </Button>
              </form>
            </div>
          </details>

          <details className="rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              {t('repository.projectsPage.settingsHeading')}
            </summary>
            <div className="mt-2 grid gap-3">
              <form
                className="grid gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  updateProject.mutate({
                    projectId,
                    title: (editTitle ?? project.title).trim(),
                    shortDescription: editDescription,
                  });
                }}
              >
                <div className="flex flex-wrap gap-1.5">
                  <Input
                    className="h-8 w-64 text-sm"
                    aria-label={t('repository.projectsPage.projectTitleAria')}
                    value={editTitle ?? project.title}
                    onChange={(event) => setEditTitle(event.target.value)}
                  />
                  <Input
                    className="h-8 min-w-52 flex-1 text-sm"
                    aria-label={t('repository.projectsPage.shortDescriptionAria')}
                    placeholder={t('repository.projectsPage.shortDescriptionPlaceholder')}
                    value={editDescription || project.shortDescription}
                    onChange={(event) => setEditDescription(event.target.value)}
                  />
                  <Button size="sm" type="submit">
                    {t('repository.projectsPage.save')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() => updateProject.mutate({ projectId, public: !project.public })}
                  >
                    {project.public
                      ? t('repository.projectsPage.makePrivate')
                      : t('repository.projectsPage.makePublic')}
                  </Button>
                </div>
              </form>
              {project.readme ? <MarkdownBody text={project.readme} /> : null}
              <div className="grid gap-1 text-sm">
                <span className="font-medium">
                  {t('repository.projectsPage.linkedRepositories')}
                </span>
                {repositories.map((repo) => (
                  <span key={repo.nameWithOwner} className="flex items-center gap-2">
                    <button
                      type="button"
                      className="hover:underline"
                      onClick={() =>
                        navigate({ kind: 'repo', repo: repo.nameWithOwner, tab: 'projects' })
                      }
                    >
                      {repo.nameWithOwner}
                    </button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 text-xs text-destructive"
                      onClick={() => {
                        const repository = splitFullName(repo.nameWithOwner);
                        if (repository)
                          linkRepository.mutate({ projectId, repository, linked: false });
                      }}
                    >
                      {t('repository.projectsPage.unlink')}
                    </Button>
                  </span>
                ))}
                <form
                  className="flex gap-1.5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const repository = splitFullName(linkRepo);
                    if (repository) linkRepository.mutate({ projectId, repository, linked: true });
                  }}
                >
                  <Input
                    className="h-7 w-52 text-xs"
                    placeholder={t('repository.projectsPage.repoPlaceholder')}
                    value={linkRepo}
                    onChange={(event) => setLinkRepo(event.target.value)}
                  />
                  <Button size="sm" variant="outline" className="h-7 text-xs" type="submit">
                    {t('repository.projectsPage.linkRepository')}
                  </Button>
                </form>
              </div>
              <div className="grid gap-1 text-sm">
                <span className="font-medium">{t('repository.projectsPage.workflows')}</span>
                <p className="text-xs text-muted-foreground">
                  {t('repository.projectsPage.workflowsNote')}
                </p>
                {workflows.length === 0 ? (
                  <span className="text-muted-foreground">
                    {t('repository.projectsPage.noWorkflows')}
                  </span>
                ) : (
                  workflows.map((workflow) => (
                    <span key={workflow.id} className="flex items-center gap-2">
                      {workflow.name}
                      <Badge variant="secondary" className="text-[10px]">
                        {workflow.enabled
                          ? t('repository.projectsPage.enabled')
                          : t('repository.projectsPage.disabled')}
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 text-xs text-destructive"
                        onClick={() => deleteWorkflow.mutate({ workflowId: workflow.id })}
                      >
                        {t('repository.projectsPage.delete')}
                      </Button>
                    </span>
                  ))
                )}
              </div>
              <div className="grid gap-1.5 text-sm">
                <span className="font-medium">{t('repository.projectsPage.statusUpdates')}</span>
                {statusUpdates.map((update) => (
                  <div key={update.id} className="rounded-md bg-muted/40 px-2.5 py-2">
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {update.status ? (
                        <Badge variant="secondary">{projectStatusLabel(t, update.status)}</Badge>
                      ) : null}
                      {update.creator ? <UserChip user={update.creator} /> : null}
                      <span>{relativeTime(update.createdAt)}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-auto h-6 text-xs text-destructive"
                        onClick={() => deleteStatus.mutate({ statusUpdateId: update.id })}
                      >
                        {t('repository.projectsPage.delete')}
                      </Button>
                    </span>
                    <MarkdownBody
                      text={update.body}
                      empty={t('repository.projectsPage.noStatusBody')}
                    />
                  </div>
                ))}
                <form
                  className="grid gap-1.5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    createStatus.mutate({ projectId, body: statusBody, status: statusKind });
                  }}
                >
                  <Textarea
                    rows={2}
                    placeholder={t('repository.projectsPage.statusPlaceholder')}
                    value={statusBody}
                    onChange={(event) => setStatusBody(event.target.value)}
                  />
                  <span className="flex gap-1.5">
                    <select
                      aria-label={t('repository.projectsPage.statusAria')}
                      className={selectClassName}
                      value={statusKind}
                      onChange={(event) => setStatusKind(event.target.value as typeof statusKind)}
                    >
                      <option value="ON_TRACK">{t('repository.projectsPage.statusOnTrack')}</option>
                      <option value="AT_RISK">{t('repository.projectsPage.statusAtRisk')}</option>
                      <option value="OFF_TRACK">
                        {t('repository.projectsPage.statusOffTrack')}
                      </option>
                      <option value="COMPLETE">
                        {t('repository.projectsPage.statusComplete')}
                      </option>
                      <option value="INACTIVE">
                        {t('repository.projectsPage.statusInactive')}
                      </option>
                    </select>
                    <Button size="sm" type="submit">
                      {t('repository.projectsPage.postStatus')}
                    </Button>
                  </span>
                </form>
              </div>
            </div>
          </details>
        </div>
      </ScrollArea>
    </div>
  );
}
