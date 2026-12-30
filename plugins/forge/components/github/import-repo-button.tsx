import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Import } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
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
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { parseImportSource } from '@/lib/parse-import-source';
import { useTRPC } from '@/lib/trpc';
import type { Navigate } from './projects/use-project-detail';

/** Import an external git repository into GitHub (mirror clone + push). */
export function ImportRepoButton({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [sourceUrl, setSourceUrl] = useState('');
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const source = parseImportSource(sourceUrl);
  const importRepo = useMutation(
    trpc.integrations.githubImportRepository.mutationOptions({
      onSuccess: (data) => {
        setOpen(false);
        setPassword('');
        fireAndForget(
          'refresh GitHub queries after importing a repository',
          queryClient.invalidateQueries(trpc.integrations.pathFilter()),
        );
        toast.add({
          title: t('repository.discovery.imported', { repo: data.fullName }),
          description: t('repository.discovery.refsMirrored', {
            count: data.refCount,
            source: data.sourceUrl,
          }),
        });
        navigate({ kind: 'repo', repo: data.fullName, tab: 'overview' });
      },
      onError: (error) =>
        toast.add({ title: t('repository.discovery.couldNotImport'), description: error.message }),
    }),
  );
  const formErrors = submitted
    ? collectFormErrors([
        {
          fieldId: 'github-import-source',
          label: t('repository.discovery.sourceUrlPlaceholder'),
          message: source
            ? null
            : sourceUrl.trim()
              ? t('repository.discovery.invalidSourceUrl')
              : t('formFieldRequired'),
        },
        {
          fieldId: 'github-import-name',
          label: t('repository.discovery.newRepositoryName'),
          message: name.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const sourceError = formErrors.find((e) => e.fieldId === 'github-import-source');
  const nameError = formErrors.find((e) => e.fieldId === 'github-import-name');
  const submitImport = () => {
    setSubmitted(true);
    const errors = collectFormErrors([
      {
        fieldId: 'github-import-source',
        label: t('repository.discovery.sourceUrlPlaceholder'),
        message: source
          ? null
          : sourceUrl.trim()
            ? t('repository.discovery.invalidSourceUrl')
            : t('formFieldRequired'),
      },
      {
        fieldId: 'github-import-name',
        label: t('repository.discovery.newRepositoryName'),
        message: name.trim() ? null : t('formFieldRequired'),
      },
    ]);
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    importRepo.mutate({
      sourceUrl: sourceUrl.trim(),
      name: name.trim(),
      org: org.trim() || undefined,
      private: isPrivate,
      description: '',
      sourceUsername: username.trim() || undefined,
      sourcePassword: password || undefined,
    });
  };
  const enterSubmit = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitImport();
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="h-7 px-2"
        onClick={() => {
          setSubmitted(false);
          setOpen(true);
        }}
      >
        <Import className="size-3.5" /> {t('repository.discovery.import')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repository.discovery.importRepository')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <p className="text-xs text-muted-foreground">
              {t('repository.discovery.importDescription')}
            </p>
            <FormErrorSummary errors={formErrors} />
            <span className="grid gap-1">
              <label htmlFor="github-import-source" className="text-xs text-muted-foreground">
                {t('repository.discovery.sourceUrlPlaceholder')}
                <RequiredMark />
              </label>
              <Input
                id="github-import-source"
                value={sourceUrl}
                onChange={(event) => {
                  setSourceUrl(event.target.value);
                  const parsed = parseImportSource(event.target.value);
                  if (parsed && !name) setName(parsed.suggestedName);
                }}
                onKeyDown={enterSubmit}
                placeholder={t('repository.discovery.sourceUrlPlaceholder')}
                aria-required="true"
                aria-invalid={!!sourceError}
                aria-describedby={sourceError ? 'github-import-source-error' : undefined}
              />
              {sourceError ? (
                <span id="github-import-source-error" className="text-xs text-destructive">
                  {sourceError.message}
                </span>
              ) : null}
            </span>
            <span className="grid gap-1">
              <label htmlFor="github-import-name" className="text-xs text-muted-foreground">
                {t('repository.discovery.newRepositoryName')}
                <RequiredMark />
              </label>
              <Input
                id="github-import-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={enterSubmit}
                placeholder={t('repository.discovery.newRepositoryName')}
                aria-required="true"
                aria-invalid={!!nameError}
                aria-describedby={nameError ? 'github-import-name-error' : undefined}
              />
              {nameError ? (
                <span id="github-import-name-error" className="text-xs text-destructive">
                  {nameError.message}
                </span>
              ) : null}
            </span>
            <Input
              value={org}
              onChange={(event) => setOrg(event.target.value)}
              placeholder={t('repository.discovery.organizationOptional')}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder={t('repository.discovery.sourceUsername')}
                autoComplete="off"
              />
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={t('repository.discovery.sourcePassword')}
                autoComplete="off"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(event) => setIsPrivate(event.target.checked)}
              />
              {t('repository.discovery.privateRepository')}
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button disabled={importRepo.isPending} onClick={submitImport}>
              {importRepo.isPending
                ? t('repository.discovery.importing')
                : t('repository.discovery.beginImport')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
