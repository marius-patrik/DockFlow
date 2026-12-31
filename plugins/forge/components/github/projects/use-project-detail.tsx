import { boardGroupField } from '@dockflow/plugin-forge/functions/board-group-field';
import { filterProjectItems } from '@dockflow/plugin-forge/functions/filter-project-items';
/** Extracted from ../projects.tsx (ratchet split): GitHub project detail data, filtering and actions hook. Behavior preserved verbatim. */

import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { GitHubRoute } from '../../../functions/github-route';
import { getForgeHost } from '../../forge-host/get-forge-host';
import { githubErrorToast, useInvalidateGitHub } from '../shared';

/**
 * GitHub Projects (ProjectV2) surfaces (parity slice 11): list for
 * viewer/owner/repo scopes and a detail with board/table/roadmap
 * layouts rendered from the project's own views, field management,
 * item add/edit/archive, workflows and status updates. Views and
 * workflows are read-only in GitHub's GraphQL API (workflow delete
 * excepted) — stated in the UI, not faked.
 */

export type Navigate = (route: GitHubRoute) => void;
export type Layout = 'board' | 'table' | 'roadmap';

export function useProjectDetail({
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
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const resolved = useQuery({
    ...trpc.integrations.githubProjects.queryOptions({
      scope: 'owner',
      owner,
      query: '',
      state: 'ALL',
    }),
    enabled: !id && Boolean(owner && number),
    // Degraded server result (data.error) is not a query error; do not
    // retry-hammer GitHub when the connection cannot list projects.
    retry: false,
    staleTime: 60_000,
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
  return {
    t,
    resolved,
    projectId,
    archived,
    setArchived,
    layout,
    setLayout,
    setGroupFieldId,
    filter,
    setFilter,
    detail,
    draftTitle,
    setDraftTitle,
    draftBody,
    setDraftBody,
    addRepo,
    setAddRepo,
    addNumber,
    setAddNumber,
    addKind,
    setAddKind,
    editTitle,
    setEditTitle,
    editDescription,
    setEditDescription,
    linkRepo,
    setLinkRepo,
    statusBody,
    setStatusBody,
    statusKind,
    setStatusKind,
    fieldName,
    setFieldName,
    fieldType,
    setFieldType,
    fieldOptions,
    setFieldOptions,
    confirmDelete,
    setConfirmDelete,
    renameValues,
    setRenameValues,
    addDraft,
    addItem,
    updateProject,
    deleteProject,
    copyProject,
    createField,
    deleteField,
    renameField,
    linkRepository,
    deleteWorkflow,
    createStatus,
    deleteStatus,
    data,
    groupField,
    items,
    owner,
    number,
    navigate,
  };
}
