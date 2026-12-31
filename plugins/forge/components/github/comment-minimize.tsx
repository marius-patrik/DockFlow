import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { minimizedReasonKey } from '@dockflow/lib/github-comment-minimize';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  COMMENT_MINIMIZE_CLASSIFIERS,
  type CommentMinimizeClassifier,
  type CommentMinimizedState,
} from '../../functions/github-comment-minimize';
import { getForgeHost } from '../forge-host/get-forge-host';
import { githubErrorToast, selectClassName, useInvalidateGitHub } from './shared';
/**
 * Minimized (hidden) comment wrapper (slice 47), shared by issue/PR
 * threads, inline review comments and discussion comments/replies.
 * Minimized comments render collapsed with the reason and a peek
 * toggle; permitted viewers get Hide (reason picker) / Unhide.
 */
export function CommentMinimize({
  subjectId,
  state,
  children,
}: {
  subjectId: string | null;
  state: CommentMinimizedState;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [peek, setPeek] = useState(false);
  const [reason, setReason] = useState<CommentMinimizeClassifier>('OFF_TOPIC');
  const minimize = useMutation(
    trpc.integrations.githubMinimizeComment.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.minimize.couldNotUpdate')),
    }),
  );
  const unminimize = useMutation(
    trpc.integrations.githubUnminimizeComment.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.minimize.couldNotUpdate')),
    }),
  );
  const pending = minimize.isPending || unminimize.isPending;

  if (state.isMinimized) {
    return (
      <div className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground">
          <EyeOff className="size-3.5" />
          <span>
            {state.minimizedReason
              ? t('repository.minimize.hiddenAs', {
                  reason: t(`repository.minimize.${minimizedReasonKey(state.minimizedReason)}`),
                })
              : t('repository.minimize.hidden')}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            aria-expanded={peek}
            onClick={() => setPeek((value) => !value)}
          >
            <Eye className="size-3.5" />{' '}
            {peek ? t('repository.minimize.hidePeek') : t('repository.minimize.show')}
          </Button>
          {state.viewerCanMinimize && subjectId ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-1.5"
              disabled={pending}
              onClick={() => unminimize.mutate({ subjectId })}
            >
              {t('repository.minimize.unhide')}
            </Button>
          ) : null}
        </div>
        {peek ? children : null}
      </div>
    );
  }

  if (!state.viewerCanMinimize || !subjectId) return <>{children}</>;
  return (
    <div className="grid gap-1">
      {children}
      <span className="flex flex-wrap items-center gap-1.5">
        <ChoiceSelect
          aria-label={t('repository.minimize.reason')}
          className={selectClassName}
          value={reason}
          onValueChange={(event) => setReason(event as CommentMinimizeClassifier)}
        >
          {COMMENT_MINIMIZE_CLASSIFIERS.map((classifier) => (
            <option key={classifier} value={classifier}>
              {t(`repository.minimize.${minimizedReasonKey(classifier)}`)}
            </option>
          ))}
        </ChoiceSelect>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          disabled={pending}
          onClick={() => minimize.mutate({ subjectId, classifier: reason })}
        >
          <EyeOff className="size-3.5" /> {t('repository.minimize.hideComment')}
        </Button>
      </span>
    </div>
  );
}
