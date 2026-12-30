<<<<<<<< HEAD:plugins/forge/components/github/repo-detail/create-dialog.tsx
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
========
/** Part 2 of 2 — split from ../repo-detail.tsx; entry re-exports all parts. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/repo-detail/part-02.tsx
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
<<<<<<<< HEAD:plugins/forge/components/github/repo-detail/create-dialog.tsx
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import type { GitHubRoute } from '@/lib/github-route';
import type { GitHubTemplate } from '@/lib/github-thread-discovery';
import { missingRequiredFields } from '@/lib/missing-required-fields';
import { renderIssueFormBody } from '@/lib/render-issue-form-body';
import { useTRPC } from '@/lib/trpc';
import { useFormRecovery } from '../../use-form-recovery';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { TemplateFormFields } from '../template-form-fields';
========
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useFormRecovery } from '@dockflow/lib/components/use-form-recovery';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { type File, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../../functions/github-route';
import {
  type GitHubTemplate,
  missingRequiredFields,
  renderIssueFormBody,
} from '../../../functions/github-thread-discovery';
import { getForgeHost } from '../../forge-host/get-forge-host';
import { selectClassName, splitRepo } from '../shared';
import { TemplateFormFields } from '../thread-discovery';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/repo-detail/part-02.tsx

export function CreateDialog({
  kind,
  prefill,
  fullName,
  defaultBranch,
  branches,
  onClose,
  onCreated,
}: {
  kind: 'issue' | 'pull' | null;
  prefill?: { title: string; body: string } | null;
  fullName: string;
  defaultBranch: string;
  branches: string[];
  onClose: () => void;
  onCreated: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const { owner, repo } = splitRepo(fullName);
  const [title, setTitle] = useState(prefill?.title ?? '');
  const [body, setBody] = useState(prefill?.body ?? '');
  const [head, setHead] = useState('');
  const [baseBranch, setBaseBranch] = useState(defaultBranch);
  const [draft, setDraft] = useState(false);
  const [templatePath, setTemplatePath] = useState('');
  const [formValues, setFormValues] = useState<Record<string, string | string[]>>({});
  const [submitted, setSubmitted] = useState(false);
  const recovery = useFormRecovery(
    `github-create:${kind ?? 'closed'}:${fullName}`,
    { title, body, head, baseBranch, templatePath },
    (recovered) => {
      if (recovered.title) setTitle(recovered.title);
      if (recovered.body) setBody(recovered.body);
      if (recovered.head) setHead(recovered.head);
      if (recovered.baseBranch) setBaseBranch(recovered.baseBranch);
      if (recovered.templatePath) setTemplatePath(recovered.templatePath);
    },
  );
  const discardRecovered = () => {
    recovery.clear();
    setTitle('');
    setBody('');
    setHead('');
    setBaseBranch(defaultBranch);
    setTemplatePath('');
    setFormValues({});
  };
  const templates = useQuery({
    ...trpc.integrations.githubTemplates.queryOptions({
      owner,
      repo,
      kind: kind ?? 'issue',
    }),
    enabled: kind !== null,
  });
  const template: GitHubTemplate | undefined = templates.data?.templates.find(
    (entry) => entry.path === templatePath,
  );
  const blankAllowed = kind !== 'issue' || (templates.data?.config.blankIssuesEnabled ?? true);
  const chooseTemplate = (path: string) => {
    setTemplatePath(path);
    setFormValues({});
    const chosen = templates.data?.templates.find((entry) => entry.path === path);
    setTitle(chosen?.title ?? '');
    setBody(chosen && !chosen.form ? chosen.body : '');
  };
  const missing = template?.form ? missingRequiredFields(template, formValues) : [];
  const effectiveBody = template?.form ? renderIssueFormBody(template, formValues) : body;

  const createIssue = useMutation(
    trpc.integrations.githubCreateIssue.mutationOptions({
      onSuccess: (data) => {
        recovery.clear();
        toast.add({ title: t('repository.detailPage.issueCreated', { number: data.number }) });
        onCreated({ kind: 'issue', repo: fullName, number: data.number });
      },
      onError: (error) =>
        toast.add({
          title: t('repository.detailPage.issueCreateFailed'),
          description: error.message,
        }),
    }),
  );
  const createPull = useMutation(
    trpc.integrations.githubCreatePullRequest.mutationOptions({
      onSuccess: (data) => {
        recovery.clear();
        toast.add({ title: t('repository.detailPage.pullCreated', { number: data.number }) });
        onCreated({ kind: 'pull', repo: fullName, number: data.number });
      },
      onError: (error) =>
        toast.add({
          title: t('repository.detailPage.pullCreateFailed'),
          description: error.message,
        }),
    }),
  );
  const pending = createIssue.isPending || createPull.isPending;
  const validate = () =>
    collectFormErrors([
      ...(kind === 'pull'
        ? [
            {
              fieldId: 'github-create-head',
              label: t('repository.detailPage.headBranch'),
              message: head ? null : t('formFieldRequired'),
            },
          ]
        : []),
      {
        fieldId: 'github-create-template',
        label: t('repository.detailPage.template'),
        message: !blankAllowed && !template ? t('repository.detailPage.templateRequired') : null,
      },
      {
        fieldId: 'github-create-title',
        label: t('repository.detailPage.titlePlaceholder'),
        message: title.trim() ? null : t('formFieldRequired'),
      },
      {
        fieldId: 'github-create-template-fields',
        label: t('repository.detailPage.template'),
        message:
          missing.length > 0
            ? t('repository.detailPage.required', { fields: missing.join(', ') })
            : null,
      },
    ]);
  const formErrors = submitted ? validate() : [];
  const headError = formErrors.find((e) => e.fieldId === 'github-create-head');
  const templateError = formErrors.find((e) => e.fieldId === 'github-create-template');
  const titleError = formErrors.find((e) => e.fieldId === 'github-create-title');
  const submitCreate = () => {
    setSubmitted(true);
    const first = validate()[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    if (kind === 'issue')
      createIssue.mutate({
        owner,
        repo,
        title: title.trim(),
        body: effectiveBody,
        labels: template?.labels ?? [],
        assignees: template?.assignees ?? [],
      });
    else
      createPull.mutate({
        owner,
        repo,
        title: title.trim(),
        body: effectiveBody,
        head,
        base: baseBranch,
        draft,
      });
  };

  return (
    <Dialog open={kind !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {kind === 'issue' ? t('repository.newIssue') : t('repository.newPullRequest')}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <FormErrorSummary errors={formErrors} />
          {recovery.restored ? (
            <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
              {t('formRecovered')}
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-1 text-xs"
                onClick={discardRecovered}
              >
                {t('formRecoveredDiscard')}
              </Button>
            </p>
          ) : null}
          {kind === 'pull' ? (
            <div className="flex flex-wrap items-end gap-2 text-xs">
              <span className="grid gap-1">
                <label htmlFor="github-create-head" className="text-muted-foreground">
                  {t('repository.detailPage.headBranch')}
                  <RequiredMark />
                </label>
                <select
                  id="github-create-head"
                  className={selectClassName}
                  value={head}
                  onChange={(event) => setHead(event.target.value)}
                  aria-required="true"
                  aria-invalid={!!headError}
                  aria-describedby={headError ? 'github-create-head-error' : undefined}
                >
                  <option value="">{t('repository.detailPage.headBranchPlaceholder')}</option>
                  {branches.map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </select>
                {headError ? (
                  <span id="github-create-head-error" className="text-destructive">
                    {headError.message}
                  </span>
                ) : null}
              </span>
              <span>→</span>
              <select
                aria-label={t('repository.detailPage.baseBranch')}
                className={selectClassName}
                value={baseBranch}
                onChange={(event) => setBaseBranch(event.target.value)}
              >
                {[defaultBranch, ...branches.filter((branch) => branch !== defaultBranch)].map(
                  (branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ),
                )}
              </select>
              <label className="flex items-center gap-1 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={draft}
                  onChange={(event) => setDraft(event.target.checked)}
                />
                {t('repository.detailPage.draft')}
              </label>
            </div>
          ) : null}
          {templates.data && templates.data.templates.length > 0 ? (
            <div className="grid gap-1">
              <label htmlFor="github-create-template" className="text-xs text-muted-foreground">
                {t('repository.detailPage.template')}
                {!blankAllowed ? <RequiredMark /> : null}
              </label>
              <select
                id="github-create-template"
                className={selectClassName}
                value={templatePath}
                onChange={(event) => chooseTemplate(event.target.value)}
                aria-required={!blankAllowed || undefined}
                aria-invalid={!!templateError}
                aria-describedby={templateError ? 'github-create-template-error' : undefined}
              >
                {blankAllowed ? (
                  <option value="">
                    {kind === 'issue'
                      ? t('repository.detailPage.blankIssue')
                      : t('repository.detailPage.blankPull')}
                  </option>
                ) : null}
                {templates.data.templates.map((entry) => (
                  <option key={entry.path} value={entry.path}>
                    {entry.name}
                    {entry.description ? ` — ${entry.description}` : ''}
                  </option>
                ))}
              </select>
              {templateError ? (
                <span id="github-create-template-error" className="text-xs text-destructive">
                  {templateError.message}
                </span>
              ) : null}
              {templates.data.config.contactLinks.map((link) => (
                <span key={link.url} className="text-caption text-muted-foreground">
                  {link.name}: {link.about} ({link.url})
                </span>
              ))}
            </div>
          ) : null}
          <span className="grid gap-1">
            <label htmlFor="github-create-title" className="text-xs text-muted-foreground">
              {t('repository.detailPage.titlePlaceholder')}
              <RequiredMark />
            </label>
            <Input
              id="github-create-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  submitCreate();
                }
              }}
              placeholder={t('repository.detailPage.titlePlaceholder')}
              aria-required="true"
              aria-invalid={!!titleError}
              aria-describedby={titleError ? 'github-create-title-error' : undefined}
            />
            {titleError ? (
              <span id="github-create-title-error" className="text-xs text-destructive">
                {titleError.message}
              </span>
            ) : null}
          </span>
          {template?.form ? (
            <div id="github-create-template-fields" tabIndex={-1}>
              <TemplateFormFields
                template={template}
                values={formValues}
                onChange={setFormValues}
              />
            </div>
          ) : (
            <Textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={t('repository.detailPage.descriptionPlaceholder')}
              rows={6}
            />
          )}
          {submitted && missing.length > 0 ? (
            <span className="text-caption text-destructive">
              {t('repository.detailPage.required', { fields: missing.join(', ') })}
            </span>
          ) : null}
          {template && (template.labels.length > 0 || template.assignees.length > 0) ? (
            <span className="text-caption text-muted-foreground">
              {t('repository.detailPage.templateApplies')}
              {template.labels.length > 0
                ? t('repository.detailPage.templateLabels', { labels: template.labels.join(', ') })
                : ''}
              {template.assignees.length > 0
                ? t('repository.detailPage.templateAssignees', {
                    assignees: template.assignees.join(', '),
                  })
                : ''}
            </span>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.cancel')}
          </Button>
          <Button disabled={pending} onClick={submitCreate}>
            {pending
              ? t('repository.creating')
              : kind === 'issue'
                ? t('repository.detailPage.createIssue')
                : t('repository.detailPage.createPull')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
<<<<<<<< HEAD:plugins/forge/components/github/repo-detail/create-dialog.tsx
========

/** Create a text file or upload files (picker + drag-drop) with a commit. */
export function CreateFileBar({
  fullName,
  directory,
  branch,
  onDone,
}: {
  fullName: string;
  directory: string;
  branch: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const { owner, repo } = splitRepo(fullName);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const recovery = useFormRecovery(
    `github-new-file:${fullName}:${directory}:${branch}`,
    { name, content, message },
    (recovered) => {
      if (recovered.name) setName(recovered.name);
      if (recovered.content) setContent(recovered.content);
      if (recovered.message) setMessage(recovered.message);
    },
  );
  const discardRecovered = () => {
    recovery.clear();
    setName('');
    setContent('');
    setMessage('');
  };
  const fail = (error: { message: string }) =>
    toast.add({ title: t('repository.detailPage.writeFailed'), description: error.message });
  const write = useMutation(
    trpc.integrations.githubWriteFile.mutationOptions({
      onSuccess: () => {
        recovery.clear();
        toast.add({ title: t('repository.detailPage.fileCreated') });
        setOpen(false);
        setName('');
        setContent('');
        setMessage('');
        onDone();
      },
      onError: fail,
    }),
  );
  const upload = useMutation(
    trpc.integrations.githubUploadFile.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: t('repository.detailPage.uploaded', { path: data.path }) });
        onDone();
      },
      onError: fail,
    }),
  );
  const formErrors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-new-file-name',
            label: t('repository.detailPage.filePath'),
            value: name,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const nameError = formErrors[0];
  const submitFile = () => {
    setSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'github-new-file-name',
          label: t('repository.detailPage.filePath'),
          value: name,
        },
      ],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    write.mutate({
      owner,
      repo,
      path: directory ? `${directory}/${name.trim()}` : name.trim(),
      content,
      message: message.trim() || t('repository.detailPage.createNamed', { name: name.trim() }),
      branch,
    });
  };
  const uploadFiles = async (files: FileList | File[]) => {
    for (const file of [...files].slice(0, 10)) {
      const buffer = await file.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let index = 0; index < bytes.length; index += 8192) {
        binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
      }
      upload.mutate({
        owner,
        repo,
        path: directory ? `${directory}/${file.name}` : file.name,
        contentBase64: btoa(binary),
        message: t('repository.detailPage.uploadMessage', { name: file.name }),
        branch,
      });
    }
  };
  return (
    <section
      aria-label={t('repository.detailPage.newFileAria')}
      className="flex items-center gap-1.5 px-3 pt-2"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        fireAndForget('upload dropped files to repository', uploadFiles(event.dataTransfer.files));
      }}
    >
      <Button
        size="sm"
        variant="outline"
        className="h-7 text-xs"
        onClick={() => {
          setSubmitted(false);
          setOpen(true);
        }}
      >
        <Plus className="size-3.5" /> {t('repository.detailPage.newFile')}
      </Button>
      <label className="inline-flex h-7 cursor-pointer items-center rounded-md border border-border px-2 text-xs hover:bg-accent">
        {t('repository.detailPage.uploadFiles')}
        <input
          type="file"
          multiple
          className="sr-only"
          aria-label={t('repository.detailPage.uploadFiles')}
          onChange={(event) => {
            if (event.target.files) void uploadFiles(event.target.files);
            event.target.value = '';
          }}
        />
      </label>
      <span className="text-caption text-muted-foreground">
        {t('repository.detailPage.dropHere')}
        {directory ? t('repository.detailPage.dropInto', { directory }) : ''}
        {t('repository.detailPage.commitsTo', { branch })}
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {directory
                ? t('repository.detailPage.newFileIn', { directory })
                : t('repository.detailPage.newFile')}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <FormErrorSummary errors={formErrors} />
            {recovery.restored ? (
              <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                {t('formRecovered')}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1 text-xs"
                  onClick={discardRecovered}
                >
                  {t('formRecoveredDiscard')}
                </Button>
              </p>
            ) : null}
            <span className="grid gap-1">
              <label htmlFor="github-new-file-name" className="text-xs text-muted-foreground">
                {t('repository.detailPage.filePath')}
                <RequiredMark />
              </label>
              <Input
                id="github-new-file-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    submitFile();
                  }
                }}
                placeholder="path/to/file.txt"
                aria-required="true"
                aria-invalid={!!nameError}
                aria-describedby={nameError ? 'github-new-file-name-error' : undefined}
              />
              {nameError ? (
                <span id="github-new-file-name-error" className="text-xs text-destructive">
                  {nameError.message}
                </span>
              ) : null}
            </span>
            <Textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder={t('repository.detailPage.fileContent')}
              rows={8}
              aria-label={t('repository.detailPage.fileContent')}
            />
            <Input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={
                name
                  ? t('repository.detailPage.createNamed', { name })
                  : t('repository.detailPage.commitMessage')
              }
              aria-label={t('repository.detailPage.commitMessage')}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button disabled={write.isPending} onClick={submitFile}>
              {write.isPending
                ? t('repository.detailPage.committing')
                : t('repository.detailPage.createFile')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/repo-detail/part-02.tsx
