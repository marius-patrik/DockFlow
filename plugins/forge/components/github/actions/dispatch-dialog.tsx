<<<<<<<< HEAD:plugins/forge/components/github/actions/dispatch-dialog.tsx
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
========
/** Part 2 of 2 — split from ../actions.tsx; entry re-exports all parts. */

import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/actions/part-02.tsx
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
<<<<<<<< HEAD:plugins/forge/components/github/actions/dispatch-dialog.tsx
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
========
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { formatCount } from '@dockflow/lib/number-format/format-count';
import { filterLogLines } from '@dockflow/lib/panel-ux/filter-log-lines';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getForgeHost } from '../../forge-host/get-forge-host';
import {
  githubErrorToast,
  saveBase64Download,
  selectClassName,
  splitRepo,
  useInvalidateGitHub,
} from '../shared';
import type { JobShape } from './part-01';
import { actionsStatusLabel, RunIcon } from './part-01';

export function JobDetail({ fullName, job }: { fullName: string; job: JobShape }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const base = splitRepo(fullName);
  const [showLogs, setShowLogs] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const logs = useQuery({
    ...trpc.integrations.githubJobLogs.queryOptions({ ...base, jobId: job.id }),
    enabled: showLogs,
  });
  const annotations = useQuery({
    ...trpc.integrations.githubJobAnnotations.queryOptions({ ...base, jobId: job.id }),
    enabled: showLogs,
  });
  const filteredLog = useMemo(
    () => filterLogLines(logs.data?.text ?? '', logSearch),
    [logs.data?.text, logSearch],
  );
  const visibleLog = filteredLog.lines
    .map((line) => (line.number > 0 ? `${line.number}  ${line.text}` : line.text))
    .join('\n');

  return (
    <div className="grid gap-0.5 py-1">
      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <RunIcon status={job.status} conclusion={job.conclusion} />
        {job.name}
        <span className="text-xs text-muted-foreground">
          {actionsStatusLabel(t, job.conclusion ?? job.status)}
        </span>
        <Button size="sm" variant="ghost" onClick={() => setShowLogs(!showLogs)}>
          {showLogs ? t('repository.actions.hideLogs') : t('repository.actions.logs')}
        </Button>
      </span>
      {job.steps.map((step) => (
        <span
          key={step.number}
          className="ms-6 flex items-center gap-2 text-xs text-muted-foreground"
        >
          <RunIcon status={step.status} conclusion={step.conclusion} />
          {step.name}
        </span>
      ))}
      {showLogs ? (
        <div className="ms-6 grid gap-2 py-1">
          {annotations.data && annotations.data.length > 0 ? (
            <div className="grid gap-1">
              {annotations.data.map((annotation) => (
                <div
                  key={`${annotation.path}-${annotation.startLine}-${annotation.level}-${annotation.message}`}
                  className="rounded-md border border-border px-2 py-1 text-xs"
                >
                  <Badge
                    variant={annotation.level === 'failure' ? 'destructive' : 'secondary'}
                    className="me-2 px-1.5 text-mini"
                  >
                    {annotation.level === 'failure'
                      ? t('repository.actions.levelFailure')
                      : annotation.level === 'warning'
                        ? t('repository.actions.levelWarning')
                        : annotation.level === 'notice'
                          ? t('repository.actions.levelNotice')
                          : annotation.level}
                  </Badge>
                  <span className="font-mono">
                    {annotation.path}:{annotation.startLine}
                  </span>{' '}
                  {annotation.title ? (
                    <span className="font-medium">{annotation.title} — </span>
                  ) : null}
                  {annotation.message}
                </div>
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative min-w-0 flex-1">
              <Search className="absolute top-1/2 start-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={logSearch}
                onChange={(event) => setLogSearch(event.target.value)}
                placeholder={t('repository.actions.searchLogsPlaceholder')}
                aria-label={t('repository.actions.searchLogs')}
                className="h-7 ps-7 text-xs"
              />
            </span>
            {logSearch.trim() ? (
              <>
                <span className="text-xs text-muted-foreground" role="status">
                  {t('repository.actions.logMatchCount', {
                    count: filteredLog.matchCount,
                    total: formatCount(filteredLog.totalLines, getShellHost().language() ?? 'en'),
                  })}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setLogSearch('')}>
                  {t('repository.actions.clearLogSearch')}
                </Button>
              </>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              disabled={!logs.data}
              onClick={() =>
                logs.data &&
                saveBase64Download(
                  `${job.name.replace(/[^A-Za-z0-9_-]+/g, '-')}.log`,
                  btoa(unescape(encodeURIComponent(logs.data.text))),
                )
              }
            >
              <Download className="size-3.5" /> {t('repository.actions.downloadLog')}
            </Button>
          </div>
          {logs.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : logs.isError ? (
            <PanelError title={t('repository.actions.couldNotLoadLogs')} error={logs.error} />
          ) : (
            <>
              {logs.data.truncated ? (
                <p className="text-xs text-muted-foreground">
                  {t('repository.actions.logTruncated', {
                    count: logs.data.totalChars,
                  })}
                </p>
              ) : null}
              <pre className="max-h-96 min-w-0 overflow-auto rounded-md bg-muted/50 p-2 font-mono text-caption break-all whitespace-pre-wrap">
                {visibleLog || t('repository.actions.noMatchingLogLines')}
              </pre>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/actions/part-02.tsx

export function DispatchDialog({
  fullName,
  defaultBranch,
  path,
  onClose,
}: {
  fullName: string;
  defaultBranch: string;
  path: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const [ref, setRef] = useState(defaultBranch);
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const definition = useQuery({
    ...trpc.integrations.githubWorkflowDispatchInputs.queryOptions({
      ...base,
      path: path ?? '',
    }),
    enabled: path !== null,
  });
  const dispatch = useMutation(
    trpc.integrations.githubDispatchWorkflow.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.actions.workflowRunRequested') });
        invalidate();
        onClose();
      },
      onError: githubErrorToast(t('repository.actions.couldNotRunWorkflow')),
    }),
  );
  const inputs = definition.data?.inputs ?? [];
  const inputFieldId = (name: string) =>
    `github-dispatch-input-${name.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const validate = () =>
    collectFormErrors([
      {
        fieldId: 'github-dispatch-ref',
        label: t('repository.actions.branchOrTag'),
        message: ref.trim() ? null : t('formFieldRequired'),
      },
      ...inputs
        .filter((input) => input.required)
        .map((input) => ({
          fieldId: inputFieldId(input.name),
          label: input.name,
          message: (values[input.name] ?? input.defaultValue).trim()
            ? null
            : t('formFieldRequired'),
        })),
    ]);
  const formErrors = submitted ? validate() : [];
  const refError = formErrors.find((e) => e.fieldId === 'github-dispatch-ref');
  const submitDispatch = () => {
    setSubmitted(true);
    const first = validate()[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    if (!path || !definition.data?.dispatchable) return;
    dispatch.mutate({
      ...base,
      workflowId: path.split('/').pop() ?? path,
      ref: ref.trim(),
      inputs: Object.fromEntries(
        inputs.map((input) => [input.name, values[input.name] ?? input.defaultValue]),
      ),
    });
  };
  const enterSubmit = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitDispatch();
    }
  };

  return (
    <Dialog open={path !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('repository.actions.runWorkflow')}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <p className="truncate text-xs text-muted-foreground">{path}</p>
          {definition.isPending ? (
            <Skeleton className="h-16 w-full" />
          ) : definition.isError ? (
            <PanelError
              title={t('repository.actions.couldNotLoadInputs')}
              error={definition.error}
            />
          ) : !definition.data.dispatchable ? (
            <p className="text-sm text-muted-foreground">
              {t('repository.actions.notDispatchable')}
            </p>
          ) : (
            <>
              <FormErrorSummary errors={formErrors} />
              <div className="grid gap-1 text-xs">
                <label htmlFor="github-dispatch-ref">
                  {t('repository.actions.branchOrTag')}
                  <RequiredMark />
                </label>
                <Input
                  id="github-dispatch-ref"
                  value={ref}
                  onChange={(event) => setRef(event.target.value)}
                  onKeyDown={enterSubmit}
                  aria-required="true"
                  aria-invalid={!!refError}
                  aria-describedby={refError ? 'github-dispatch-ref-error' : undefined}
                />
                {refError ? (
                  <span id="github-dispatch-ref-error" className="text-destructive">
                    {refError.message}
                  </span>
                ) : null}
              </div>
              {inputs.map((input) => {
                const inputError = formErrors.find((e) => e.fieldId === inputFieldId(input.name));
                return (
                  <div key={input.name} className="grid gap-1 text-xs">
                    <label htmlFor={inputFieldId(input.name)}>
                      {input.name}
                      {input.required ? <RequiredMark /> : null}
                    </label>
                    {input.description ? (
                      <span className="text-muted-foreground">{input.description}</span>
                    ) : null}
                    {input.type === 'choice' && input.options.length > 0 ? (
                      <select
                        id={inputFieldId(input.name)}
                        className={selectClassName}
                        value={values[input.name] ?? input.defaultValue}
                        onChange={(event) =>
                          setValues({ ...values, [input.name]: event.target.value })
                        }
                        aria-required={input.required || undefined}
                        aria-invalid={!!inputError}
                        aria-describedby={
                          inputError ? `${inputFieldId(input.name)}-error` : undefined
                        }
                      >
                        {input.options.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : input.type === 'boolean' ? (
                      <select
                        id={inputFieldId(input.name)}
                        className={selectClassName}
                        value={values[input.name] ?? input.defaultValue ?? 'false'}
                        onChange={(event) =>
                          setValues({ ...values, [input.name]: event.target.value })
                        }
                      >
                        <option value="false">false</option>
                        <option value="true">true</option>
                      </select>
                    ) : (
                      <Input
                        id={inputFieldId(input.name)}
                        value={values[input.name] ?? input.defaultValue}
                        onChange={(event) =>
                          setValues({ ...values, [input.name]: event.target.value })
                        }
                        onKeyDown={enterSubmit}
                        aria-required={input.required || undefined}
                        aria-invalid={!!inputError}
                        aria-describedby={
                          inputError ? `${inputFieldId(input.name)}-error` : undefined
                        }
                      />
                    )}
                    {inputError ? (
                      <span id={`${inputFieldId(input.name)}-error`} className="text-destructive">
                        {inputError.message}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.actions.cancel')}
          </Button>
          <Button disabled={dispatch.isPending} onClick={submitDispatch}>
            {dispatch.isPending
              ? t('repository.actions.running')
              : t('repository.actions.runWorkflow')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
