import type { CommentMinimizeClassifier } from '@dockflow/lib/github-comment-minimize';

/** i18n key suffix for a classifier: OFF_TOPIC → repository.minimize.offTopic. */
export function minimizedReasonKey(classifier: CommentMinimizeClassifier): string {
  return classifier
    .toLowerCase()
    .replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
}
