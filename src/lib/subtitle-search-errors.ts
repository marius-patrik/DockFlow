import { collectFormErrors } from './form-errors/collect-form-errors';
import type { FormFieldError } from './form-errors/form-error-types';

/** Shortest provider search title that explains itself instead of
 * silently disabling search; a blank title still searches by the
 * open media file's hash. */
export const SUBTITLE_SEARCH_MIN_LENGTH = 2;

/**
 * Provider search validation: a typed title needs at least
 * SUBTITLE_SEARCH_MIN_LENGTH characters, and a blank title needs an
 * open media file to search by hash — both explain themselves
 * through the shared form-error summary instead of a disabled button.
 */
export function subtitleSearchErrors({
  query,
  hasMedia,
}: {
  query: string;
  hasMedia: boolean;
}): FormFieldError[] {
  const trimmed = query.trim();
  const message =
    trimmed.length >= SUBTITLE_SEARCH_MIN_LENGTH
      ? null
      : trimmed.length === 1
        ? hasMedia
          ? `Enter at least ${SUBTITLE_SEARCH_MIN_LENGTH} characters, or clear the title to search by media hash.`
          : `Enter at least ${SUBTITLE_SEARCH_MIN_LENGTH} characters.`
        : hasMedia
          ? null
          : `Enter a title of at least ${SUBTITLE_SEARCH_MIN_LENGTH} characters, or open a media file to search by hash.`;
  return collectFormErrors([
    { fieldId: 'video-subtitle-search-query', label: 'Provider search title', message },
  ]);
}
