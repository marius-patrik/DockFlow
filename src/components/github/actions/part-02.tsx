/** Part 2 of 2 — split from ../actions.tsx; entry re-exports all parts. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { formatCount } from '@/lib/number-format/format-count';
import { useTRPC } from '@/lib/trpc';
import {
  githubErrorToast,
  saveBase64Download,
  selectClassName,
  splitRepo,
  useInvalidateGitHub,
} from '../shared';
import type { JobShape } from './part-01';
import { RunIcon, actionsStatusLabel } from './part-01';

export function JobDetail({ fullName, job }: { fullName: string; job: JobShape }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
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
  const visibleLog = useMemo(() => {
    const text = logs.data?.text ?? '';
    if (!logSearch.trim()) return text;
    const needle = logSearch.toLowerCase();
    return text
      .split('\n')
      .filter((line) => line.toLowerCase().includes(needle))
      .join('\n');
  }, [logs.data?.text, logSearch]);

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
          className="ml-6 flex items-center gap-2 text-xs text-muted-foreground"
        >
          <RunIcon status={step.status} conclusion={step.conclusion} />
          {step.name}
        </span>
      ))}
      {showLogs ? (
        <div className="ml-6 grid gap-2 py-1">
          {annotations.data && annotations.data.length > 0 ? (
            <div className="grid gap-1">
              {annotations.data.map((annotation) => (
                <div
                  key={`${annotation.path}-${annotation.startLine}-${annotation.level}-${annotation.message}`}
                  className="rounded-md border border-border px-2 py-1 text-xs"
                >
                  <Badge
                    variant={annotation.level === 'failure' ? 'destructive' : 'secondary'}
                    className="mr-2 px-1.5 text-[10px]"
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
              <Search className="absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={logSearch}
                onChange={(event) => setLogSearch(event.target.value)}
                placeholder={t('repository.actions.searchLogsPlaceholder')}
                aria-label={t('repository.actions.searchLogs')}
                className="h-7 pl-7 text-xs"
              />
            </span>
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
                    count: formatCount(logs.data.totalChars, i18n.language),
                  })}
                </p>
              ) : null}
              <pre className="max-h-96 min-w-0 overflow-auto rounded-md bg-muted/50 p-2 font-mono text-[11px] break-all whitespace-pre-wrap">
                {visibleLog || t('repository.actions.noMatchingLogLines')}
              </pre>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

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
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const [ref, setRef] = useState(defaultBranch);
  const [values, setValues] = useState<Record<string, string>>({});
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
  const missingRequired = inputs.some(
    (input) => input.required && !(values[input.name] ?? input.defaultValue).trim(),
  );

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
              <div className="grid gap-1 text-xs">
                {t('repository.actions.branchOrTag')}
                <Input value={ref} onChange={(event) => setRef(event.target.value)} />
              </div>
              {inputs.map((input) => (
                <div key={input.name} className="grid gap-1 text-xs">
                  {input.name}
                  {input.required ? ' *' : ''}
                  {input.description ? (
                    <span className="text-muted-foreground">{input.description}</span>
                  ) : null}
                  {input.type === 'choice' && input.options.length > 0 ? (
                    <select
                      aria-label={input.name}
                      className={selectClassName}
                      value={values[input.name] ?? input.defaultValue}
                      onChange={(event) =>
                        setValues({ ...values, [input.name]: event.target.value })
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
                      aria-label={input.name}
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
                      value={values[input.name] ?? input.defaultValue}
                      onChange={(event) =>
                        setValues({ ...values, [input.name]: event.target.value })
                      }
                    />
                  )}
                </div>
              ))}
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.actions.cancel')}
          </Button>
          <Button
            disabled={
              dispatch.isPending ||
              !definition.data?.dispatchable ||
              !ref.trim() ||
              missingRequired ||
              !path
            }
            onClick={() =>
              path &&
              dispatch.mutate({
                ...base,
                workflowId: path.split('/').pop() ?? path,
                ref: ref.trim(),
                inputs: Object.fromEntries(
                  inputs.map((input) => [input.name, values[input.name] ?? input.defaultValue]),
                ),
              })
            }
          >
            {dispatch.isPending
              ? t('repository.actions.running')
              : t('repository.actions.runWorkflow')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
