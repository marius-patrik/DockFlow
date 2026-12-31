import { RequiredMark } from '@dockflow/lib/components/FormErrorSummary';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { suggestFileName } from '@dockflow/lib/smart-defaults/suggest-file-name';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { gistDraftErrors } from '../../functions/github-gist-draft-errors';
import type { FileDraft } from './gists';
import { newDraft } from './gists-new-draft';

export function FilesEditor({
  files,
  onChange,
  errors = [],
}: {
  files: FileDraft[];
  onChange: (files: FileDraft[]) => void;
  errors?: ReturnType<typeof gistDraftErrors>;
}) {
  const { t } = useTranslation();
  const update = (key: string, patch: Partial<FileDraft>) =>
    onChange(files.map((file) => (file.key === key ? { ...file, ...patch } : file)));
  return (
    <div className="grid gap-2">
      {files.map((file) => (
        <div key={file.key} className="grid gap-1.5 rounded-md border border-border p-2">
          <Label htmlFor={`gist-filename-${file.key}`} className="text-xs">
            {t('repository.gist.filename')}
            <RequiredMark />
          </Label>
          <span className="flex min-w-0 items-center gap-1.5">
            <Input
              id={`gist-filename-${file.key}`}
              aria-required
              value={file.filename}
              disabled={file.original !== null || file.removed}
              onChange={(event) => update(file.key, { filename: event.target.value })}
              placeholder="filename.ext"
              aria-label={t('repository.gist.filename')}
              className="h-7 min-w-0 flex-1 font-mono text-xs"
            />
            {file.removed ? (
              <Badge variant="destructive">{t('repository.gist.willBeDeleted')}</Badge>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 shrink-0 px-1.5"
              onClick={() =>
                file.original === null
                  ? onChange(files.filter((item) => item.key !== file.key))
                  : update(file.key, { removed: !file.removed })
              }
            >
              {file.removed ? t('repository.gist.undo') : t('repository.gist.remove')}
            </Button>
          </span>
          {errors
            .filter((error) => error.fieldId === `gist-filename-${file.key}`)
            .map((error) => (
              <p key={error.fieldId} role="alert" className="text-xs text-destructive">
                {error.message}
              </p>
            ))}
          {!file.removed ? (
            <>
              <Label htmlFor={`gist-content-${file.key}`} className="text-xs">
                {t('repository.gist.fileContent')}
                <RequiredMark />
              </Label>
              <Textarea
                id={`gist-content-${file.key}`}
                aria-required
                value={file.content}
                onChange={(event) => update(file.key, { content: event.target.value })}
                placeholder={t('repository.gist.fileContent')}
                aria-label={t('repository.gist.contentOf', {
                  filename: file.filename || t('repository.gist.newFile'),
                })}
                rows={6}
                className="min-w-0 font-mono text-xs"
              />
              {errors
                .filter((error) => error.fieldId === `gist-content-${file.key}`)
                .map((error) => (
                  <p key={error.fieldId} role="alert" className="text-xs text-destructive">
                    {error.message}
                  </p>
                ))}
            </>
          ) : null}
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="h-7 justify-self-start"
        onClick={() =>
          onChange([
            ...files,
            newDraft(
              suggestFileName({
                siblings: files.map((file) => ({ name: file.filename, type: 'file' as const })),
              }),
            ),
          ])
        }
      >
        <Plus className="size-3.5" /> {t('repository.gist.addFile')}
      </Button>
    </div>
  );
}
