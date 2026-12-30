import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Navigate } from './social';

/** Create-repository button + dialog for the repository list. */
export function CreateRepoButton({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [org, setOrg] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [autoInit, setAutoInit] = useState(false);
  const [gitignore, setGitignore] = useState('');
  const [license, setLicense] = useState('');
  const create = useMutation(
    trpc.integrations.githubCreateRepo.mutationOptions({
      onSuccess: (data) => {
        setOpen(false);
        fireAndForget(
          'refresh GitHub queries after creating a repository',
          queryClient.invalidateQueries(trpc.integrations.pathFilter()),
        );
        toast.add({ title: t('repository.socialPage.created', { name: data.fullName }) });
        navigate({ kind: 'repo', repo: data.fullName, tab: 'overview' });
      },
      onError: (error) =>
        toast.add({ title: t('repository.socialPage.createFailed'), description: error.message }),
    }),
  );
  const errors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-create-repo-name',
            label: t('repository.socialPage.repositoryName'),
            value: name,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitCreate = () => {
    setSubmitted(true);
    const first = firstFormErrorFieldId(
      validateRequiredText(
        [
          {
            fieldId: 'github-create-repo-name',
            label: t('repository.socialPage.repositoryName'),
            value: name,
          },
        ],
        t('formFieldRequired'),
      ),
    );
    if (first) return focusFormField(first);
    create.mutate({
      name: name.trim(),
      description,
      private: isPrivate,
      autoInit,
      org: org.trim() || undefined,
      gitignoreTemplate: gitignore.trim() || undefined,
      licenseTemplate: license.trim() || undefined,
    });
  };
  return (
    <>
      <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" /> {t('repository.socialPage.new')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repository.socialPage.createRepository')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <FormErrorSummary errors={errors} />
            <div className="grid gap-1">
              <Label htmlFor="github-create-repo-name" className="text-xs">
                {t('repository.socialPage.repositoryName')}
                <RequiredMark />
              </Label>
              <Input
                id="github-create-repo-name"
                aria-required
                aria-invalid={errors[0] ? true : undefined}
                aria-describedby={errors[0] ? 'github-create-repo-name-error' : undefined}
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && submitCreate()}
                placeholder={t('repository.socialPage.repositoryName')}
              />
              {errors[0] ? (
                <p id="github-create-repo-name-error" className="text-xs text-destructive">
                  {errors[0].message}
                </p>
              ) : null}
            </div>
            <Textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('repository.socialPage.descriptionOptional')}
              rows={2}
            />
            <Input
              value={org}
              onChange={(event) => setOrg(event.target.value)}
              placeholder={t('repository.socialPage.orgOptional')}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={gitignore}
                onChange={(event) => setGitignore(event.target.value)}
                placeholder={t('repository.socialPage.gitignoreTemplate')}
              />
              <Input
                value={license}
                onChange={(event) => setLicense(event.target.value)}
                placeholder={t('repository.socialPage.licenseTemplate')}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(event) => setIsPrivate(event.target.checked)}
              />
              {t('repository.socialPage.privateRepository')}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoInit}
                onChange={(event) => setAutoInit(event.target.checked)}
              />
              {t('repository.socialPage.initReadme')}
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button disabled={create.isPending} onClick={submitCreate}>
              {t('repository.socialPage.createRepository')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
