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
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useFormRecovery } from '@dockflow/lib/components/use-form-recovery';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation } from '@tanstack/react-query';
import { type File, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { splitRepo } from '../split-repo';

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
  const trpc = useTRPC();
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
