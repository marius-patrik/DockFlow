import { useMutation, useQuery } from '@tanstack/react-query';
import { KanbanSquare, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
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
  const [fieldOptions, setFieldOptions] = useState('Todo\nIn Progress\nDone');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renameValues, setRenameValues] = useState<Record<string, string>>({});

  const addDraft = useMutation(
    trpc.integrations.githubAddProjectDraft.mutationOptions({
      onSuccess: () => {
        invalidate();
        setDraftTitle('');
        setDraftBody('');
      },
      onError: githubErrorToast('Could not add draft'),
    }),
  );
  const addItem = useMutation(
    trpc.integrations.githubAddProjectItem.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not add item'),
    }),
  );
  const updateProject = useMutation(
    trpc.integrations.githubUpdateProject.mutationOptions({
      onSuccess: () => {
        invalidate();
        setEditTitle(null);
        toast.add({ title: 'Project updated' });
      },
      onError: githubErrorToast('Could not update project'),
    }),
  );
  const deleteProject = useMutation(
    trpc.integrations.githubDeleteProject.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: 'Project deleted' });
        navigate({ kind: 'projects' });
      },
      onError: githubErrorToast('Could not delete project'),
    }),
  );
  const copyProject = useMutation(
    trpc.integrations.githubCopyProject.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not copy project'),
    }),
  );
  const createField = useMutation(
    trpc.integrations.githubCreateProjectField.mutationOptions({
      onSuccess: () => {
        invalidate();
        setFieldName('');
      },
      onError: githubErrorToast('Could not create field'),
    }),
  );
  const deleteField = useMutation(
    trpc.integrations.githubDeleteProjectField.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete field'),
    }),
  );
  const renameField = useMutation(
    trpc.integrations.githubUpdateProjectField.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not rename field'),
    }),
  );
  const linkRepository = useMutation(
    trpc.integrations.githubLinkProjectRepository.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not change repository link'),
    }),
  );
  const deleteWorkflow = useMutation(
    trpc.integrations.githubDeleteProjectWorkflow.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete workflow'),
    }),
  );
  const createStatus = useMutation(
    trpc.integrations.githubCreateProjectStatusUpdate.mutationOptions({
      onSuccess: () => {
        invalidate();
        setStatusBody('');
      },
      onError: githubErrorToast('Could not post status update'),
    }),
  );
  const deleteStatus = useMutation(
    trpc.integrations.githubDeleteProjectStatusUpdate.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete status update'),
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
        title="Project not found"
        error={resolved.error ?? new Error(`No project #${number} for ${owner}.`)}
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
    return <PanelError title="Could not load project" error={detail.error} />;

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
          {project.closed ? <Badge variant="outline">closed</Badge> : null}
          {project.public ? <Badge variant="outline">public</Badge> : null}
          <span className="text-xs text-muted-foreground">
            {project.ownerLogin} · {progress.done}/{progress.total} done ({progress.percent}%)
            {data.itemTotal > data.items.length
              ? ` · showing ${data.items.length} of ${data.itemTotal}`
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
                  title: `${project.title} copy`,
                  includeDraftIssues: false,
                })
              }
            >
              Copy
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => updateProject.mutate({ projectId, closed: !project.closed })}
            >
              {project.closed ? 'Reopen' : 'Close'}
            </Button>
            {confirmDelete ? (
              <Button
                size="sm"
                variant="destructive"
                className="h-7 text-xs"
                onClick={() => deleteProject.mutate({ projectId })}
              >
                Confirm delete
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                Delete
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
            ariaLabel="Project layout"
            value={layout}
            onChange={setLayout}
            options={[
              ['board', 'Board'],
              ['table', 'Table'],
              ['roadmap', 'Roadmap'],
            ]}
          />
          {views.map((view) => (
            <button
              key={view.id}
              type="button"
              className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent"
              title={`${view.layout}${view.filter ? ` · filter: ${view.filter}` : ''}`}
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
              aria-label="Group by field"
              className={selectClassName}
              value={groupField?.id ?? ''}
              onChange={(event) => setGroupFieldId(event.target.value)}
            >
              {fields
                .filter((field) => field.dataType === 'SINGLE_SELECT')
                .map((field) => (
                  <option key={field.id} value={field.id}>
                    Group: {field.name}
                  </option>
                ))}
            </select>
          ) : null}
          <Input
            className="h-7 w-48 text-xs"
            placeholder="Filter items…"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={archived}
              onChange={(event) => setArchived(event.target.checked)}
            />
            Include archived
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
                    <th className="px-2 py-1.5 font-medium">Title</th>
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
                          {item.content.kind}
                          {item.content.number ? ` #${item.content.number}` : ''}
                          {item.content.repo ? ` · ${item.content.repo}` : ''}
                          {item.isArchived ? ' · archived' : ''}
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
                <p className="px-3 py-3 text-sm text-muted-foreground">No items match.</p>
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
                    {column.label}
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
                    <p className="text-xs text-muted-foreground">No items.</p>
                  ) : null}
                </section>
              ))}
            </div>
          )}

          <details className="rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">Add items</summary>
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
                  placeholder="Draft issue title…"
                  value={draftTitle}
                  onChange={(event) => setDraftTitle(event.target.value)}
                />
                <Textarea
                  rows={3}
                  placeholder="Draft body (markdown)…"
                  value={draftBody}
                  onChange={(event) => setDraftBody(event.target.value)}
                />
                <Button size="sm" type="submit" className="justify-self-start">
                  Add draft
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
                    placeholder="owner/repository"
                    value={addRepo}
                    onChange={(event) => setAddRepo(event.target.value)}
                  />
                  <Input
                    className="h-8 w-24 text-sm"
                    placeholder="# number"
                    inputMode="numeric"
                    value={addNumber}
                    onChange={(event) => setAddNumber(event.target.value)}
                  />
                  <select
                    aria-label="Item kind"
                    className={selectClassName}
                    value={addKind}
                    onChange={(event) => setAddKind(event.target.value as 'issue' | 'pull')}
                  >
                    <option value="issue">Issue</option>
                    <option value="pull">Pull request</option>
                  </select>
                </div>
                <Button size="sm" type="submit" className="justify-self-start">
                  Add issue / PR
                </Button>
              </form>
            </div>
          </details>

          <details className="rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              Fields ({fields.length})
            </summary>
            <div className="mt-2 grid gap-1.5">
              {fields.map((field) => (
                <div key={field.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <Input
                    className="h-7 w-40 text-sm font-medium"
                    aria-label={`Rename ${field.name}`}
                    value={renameValues[field.id] ?? field.name}
                    onChange={(event) =>
                      setRenameValues((values) => ({ ...values, [field.id]: event.target.value }))
                    }
                  />
                  <Badge variant="secondary" className="text-[10px]">
                    {field.dataType.toLowerCase().replace('_', ' ')}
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
                      Rename
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-destructive"
                      onClick={() => deleteField.mutate({ fieldId: field.id })}
                    >
                      Delete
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
                  placeholder="New field name…"
                  value={fieldName}
                  onChange={(event) => setFieldName(event.target.value)}
                />
                <select
                  aria-label="Field type"
                  className={selectClassName}
                  value={fieldType}
                  onChange={(event) => setFieldType(event.target.value as typeof fieldType)}
                >
                  <option value="TEXT">Text</option>
                  <option value="NUMBER">Number</option>
                  <option value="DATE">Date</option>
                  <option value="SINGLE_SELECT">Single select</option>
                  <option value="ITERATION">Iteration (14-day)</option>
                </select>
                {fieldType === 'SINGLE_SELECT' ? (
                  <Textarea
                    className="w-56 text-sm"
                    rows={3}
                    aria-label="Options, one per line"
                    value={fieldOptions}
                    onChange={(event) => setFieldOptions(event.target.value)}
                  />
                ) : null}
                <Button size="sm" type="submit">
                  <Plus className="size-3.5" /> Add field
                </Button>
              </form>
            </div>
          </details>

          <details className="rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              Settings, repositories, workflows, status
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
                    aria-label="Project title"
                    value={editTitle ?? project.title}
                    onChange={(event) => setEditTitle(event.target.value)}
                  />
                  <Input
                    className="h-8 min-w-52 flex-1 text-sm"
                    aria-label="Short description"
                    placeholder="Short description…"
                    value={editDescription || project.shortDescription}
                    onChange={(event) => setEditDescription(event.target.value)}
                  />
                  <Button size="sm" type="submit">
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() => updateProject.mutate({ projectId, public: !project.public })}
                  >
                    Make {project.public ? 'private' : 'public'}
                  </Button>
                </div>
              </form>
              {project.readme ? <MarkdownBody text={project.readme} /> : null}
              <div className="grid gap-1 text-sm">
                <span className="font-medium">Linked repositories</span>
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
                      Unlink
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
                    placeholder="owner/repository"
                    value={linkRepo}
                    onChange={(event) => setLinkRepo(event.target.value)}
                  />
                  <Button size="sm" variant="outline" className="h-7 text-xs" type="submit">
                    Link repository
                  </Button>
                </form>
              </div>
              <div className="grid gap-1 text-sm">
                <span className="font-medium">Workflows</span>
                <p className="text-xs text-muted-foreground">
                  GitHub's API exposes workflows read-only (delete excepted); create/edit/enable has
                  no API.
                </p>
                {workflows.length === 0 ? (
                  <span className="text-muted-foreground">No workflows.</span>
                ) : (
                  workflows.map((workflow) => (
                    <span key={workflow.id} className="flex items-center gap-2">
                      {workflow.name}
                      <Badge variant="secondary" className="text-[10px]">
                        {workflow.enabled ? 'enabled' : 'disabled'}
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 text-xs text-destructive"
                        onClick={() => deleteWorkflow.mutate({ workflowId: workflow.id })}
                      >
                        Delete
                      </Button>
                    </span>
                  ))
                )}
              </div>
              <div className="grid gap-1.5 text-sm">
                <span className="font-medium">Status updates</span>
                {statusUpdates.map((update) => (
                  <div key={update.id} className="rounded-md bg-muted/40 px-2.5 py-2">
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {update.status ? <Badge variant="secondary">{update.status}</Badge> : null}
                      {update.creator ? <UserChip user={update.creator} /> : null}
                      <span>{relativeTime(update.createdAt)}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-auto h-6 text-xs text-destructive"
                        onClick={() => deleteStatus.mutate({ statusUpdateId: update.id })}
                      >
                        Delete
                      </Button>
                    </span>
                    <MarkdownBody text={update.body} empty="No status body." />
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
                    placeholder="Status update…"
                    value={statusBody}
                    onChange={(event) => setStatusBody(event.target.value)}
                  />
                  <span className="flex gap-1.5">
                    <select
                      aria-label="Status"
                      className={selectClassName}
                      value={statusKind}
                      onChange={(event) => setStatusKind(event.target.value as typeof statusKind)}
                    >
                      <option value="ON_TRACK">On track</option>
                      <option value="AT_RISK">At risk</option>
                      <option value="OFF_TRACK">Off track</option>
                      <option value="COMPLETE">Complete</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                    <Button size="sm" type="submit">
                      Post status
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
