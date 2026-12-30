import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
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
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';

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
