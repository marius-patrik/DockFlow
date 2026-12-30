import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';

/** One gist file draft as the create/edit forms hold it. */
export interface GistFileDraft {
  key: string;
  filename: string;
  content: string;
  removed: boolean;
}

/**
 * Gist draft validation (UX §18): every kept file needs a filename
 * and content, filenames are unique — each problem lands on its
 * field (`gist-filename-<key>` / `gist-content-<key>`) so the
 * summary can focus it, instead of a silently disabled submit.
 */
export function gistDraftErrors(
  files: GistFileDraft[],
  copy: { filenameLabel: string; contentLabel: string; required: string; duplicate: string },
): FormFieldError[] {
  const kept = files.filter((file) => !file.removed);
  const seen = new Set<string>();
  return collectFormErrors(
    kept.flatMap((file) => {
      const name = file.filename.trim();
      const duplicate = name !== '' && seen.has(name.toLowerCase());
      if (name) seen.add(name.toLowerCase());
      return [
        {
          fieldId: `gist-filename-${file.key}`,
          label: copy.filenameLabel,
          message: !name ? copy.required : duplicate ? copy.duplicate : null,
        },
        {
          fieldId: `gist-content-${file.key}`,
          label: copy.contentLabel,
          message: file.content.trim() ? null : copy.required,
        },
      ];
    }),
  );
}
