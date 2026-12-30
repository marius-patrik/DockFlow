import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from './github-error-toast';
import { relativeTime } from './relative-time';
import type { BypassStatusFilter } from './security-dependencies';
import { SecuritySectionScroll as SectionScroll } from './security-section-scroll';
import { securityStateLabel } from './security-state-label';
import { SecurityUnavailable as Unavailable } from './security-unavailable';
import { splitRepo } from './split-repo';
import { ToggleChips } from './toggle-chips';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function BypassRequestsSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [status, setStatus] = useState<BypassStatusFilter>('open');
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [messageSubmitted, setMessageSubmitted] = useState(false);
  const query = useQuery(
    trpc.integrations.githubBypassRequests.queryOptions({
      owner,
      repo,
      status: status === 'all' ? undefined : status,
    }),
  );
  const review = useMutation(
    trpc.integrations.githubReviewBypassRequest.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title:
            variables.decision === 'approve'
              ? t('repository.security.bypassApproved')
              : t('repository.security.bypassDenied'),
        });
        setReviewing(null);
        setMessage('');
        setMessageSubmitted(false);
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotReviewBypass')),
    }),
  );

  const messageErrors = messageSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'bypass-review-message',
            label: t('repository.security.reviewMessage'),
            value: message,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitBypassReview = (number: number, decision: 'approve' | 'reject') => {
    setMessageSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'bypass-review-message',
          label: t('repository.security.reviewMessage'),
          value: message,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    review.mutate({ owner, repo, number, decision, message: message.trim() });
  };

  return (
    <SectionScroll>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChips
          ariaLabel={t('repository.security.bypassStatus')}
          options={[
            ['open', t('repository.security.stateOpen')],
            ['approved', t('repository.security.stateApproved')],
            ['denied', t('repository.security.stateDenied')],
            ['expired', t('repository.security.stateExpired')],
            ['all', t('repository.security.stateAllShort')],
          ]}
          value={status}
          onChange={setStatus}
        />
        <span className="text-xs text-muted-foreground">{t('repository.security.bypassHint')}</span>
      </div>
      {query.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : query.isError ? (
        <PanelError
          title={t('repository.security.couldNotLoadBypass')}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : query.data.unavailable ? (
        <Unavailable
          title={t('repository.security.bypassNotAvailable')}
          detail={query.data.unavailable}
        />
      ) : query.data.items.length === 0 ? (
        <div className="grid justify-items-start gap-1 px-2 py-3">
          <ShieldCheck className="size-5 text-success" />
          <p className="text-sm font-medium">
            {status === 'all'
              ? t('repository.security.noRequests')
              : t('repository.security.noRequestsInState', {
                  state: securityStateLabel(t, status).toLowerCase(),
                })}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('repository.security.bypassEmptyHint')}
          </p>
        </div>
      ) : (
        <div className="grid gap-1">
          {query.data.items.map((request) => (
            <div
              key={request.id || request.number}
              className="grid gap-1 rounded-md border border-border px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">
                  #{request.number} · {request.requester}
                </span>
                <Badge variant="secondary">{securityStateLabel(t, request.status)}</Badge>
                {request.secretTypes.map((secretType) => (
                  <Badge key={secretType} variant="outline">
                    {secretType}
                  </Badge>
                ))}
                <span className="ms-auto text-xs text-muted-foreground">
                  {relativeTime(request.createdAt)}
                  {request.expiresAt
                    ? ` · ${t('repository.security.expires', { time: relativeTime(request.expiresAt) })}`
                    : ''}
                </span>
              </div>
              {request.locations.length ? (
                <p className="font-mono text-caption text-muted-foreground">
                  {request.locations.join('\n')}
                </p>
              ) : null}
              {request.comment ? (
                <p className="text-sm whitespace-pre-wrap">{request.comment}</p>
              ) : null}
              {request.responses.map((response) => (
                <p key={response.id} className="text-xs text-muted-foreground">
                  {response.reviewer} · {securityStateLabel(t, response.status)} ·{' '}
                  {relativeTime(response.createdAt)}
                </p>
              ))}
              {request.status === 'open' ? (
                reviewing === request.number ? (
                  <div className="grid gap-2">
                    <FormErrorSummary errors={messageErrors} />
                    <label
                      htmlFor="bypass-review-message"
                      className="text-xs text-muted-foreground"
                    >
                      {t('repository.security.reviewMessage')}
                      <RequiredMark />
                    </label>
                    <Textarea
                      id="bypass-review-message"
                      aria-required
                      aria-invalid={messageErrors.length > 0 || undefined}
                      aria-describedby={
                        messageErrors.length > 0 ? 'bypass-review-message-error' : undefined
                      }
                      placeholder={t('repository.security.reviewMessagePlaceholder')}
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      rows={2}
                    />
                    {messageErrors.map((e) => (
                      <p
                        key={e.fieldId}
                        id="bypass-review-message-error"
                        className="text-xs text-destructive"
                      >
                        {e.message}
                      </p>
                    ))}
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setReviewing(null)}>
                        {t('repository.cancel')}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={review.isPending}
                        onClick={() => submitBypassReview(request.number, 'reject')}
                      >
                        {t('repository.security.deny')}
                      </Button>
                      <Button
                        size="sm"
                        disabled={review.isPending}
                        onClick={() => submitBypassReview(request.number, 'approve')}
                      >
                        {t('repository.security.approveBypass')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      className={cn('h-7')}
                      onClick={() => {
                        setReviewing(request.number);
                        setMessage('');
                        setMessageSubmitted(false);
                      }}
                    >
                      {t('repository.security.reviewEllipsis')}
                    </Button>
                  </div>
                )
              ) : null}
            </div>
          ))}
        </div>
      )}
    </SectionScroll>
  );
}
