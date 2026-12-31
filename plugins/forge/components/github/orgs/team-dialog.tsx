import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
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
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from '../github-error-toast';
import { selectClassName } from '../shared';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import type { TeamPrivacy, TeamSummary } from './org-types';

export function TeamDialog({
  org,
  team,
  teams,
  onClose,
}: {
  org: string;
  /** null creates a team; a team edits it. */
  team: TeamSummary | null;
  teams: TeamSummary[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [name, setName] = useState(team?.name ?? '');
  const [description, setDescription] = useState(team?.description ?? '');
  const [privacy, setPrivacy] = useState<TeamPrivacy>(
    team?.privacy === 'secret' ? 'secret' : 'closed',
  );
  const [parentTeamId, setParentTeamId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const done = (title: string) => () => {
    toast.add({ title });
    invalidate();
    onClose();
  };
  const create = useMutation(
    trpc.integrations.githubCreateTeam.mutationOptions({
      onSuccess: done(t('repository.orgsPage.teamCreated')),
      onError: githubErrorToast(t('repository.orgsPage.teamCreateFailed')),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateTeam.mutationOptions({
      onSuccess: done(t('repository.orgsPage.teamUpdated')),
      onError: githubErrorToast(t('repository.orgsPage.teamUpdateFailed')),
    }),
  );
  const pending = create.isPending || update.isPending;
  const errors = submitted
    ? validateRequiredText(
        [{ fieldId: 'github-team-name', label: t('repository.orgsPage.teamName'), value: name }],
        t('formFieldRequired'),
      )
    : [];
  const submit = () => {
    setSubmitted(true);
    if (!name.trim()) {
      focusFormField('github-team-name');
      return;
    }
    if (team) {
      update.mutate({
        org,
        teamSlug: team.slug,
        name: name.trim(),
        description: description.trim(),
        privacy,
      });
    } else {
      create.mutate({
        org,
        name: name.trim(),
        description: description.trim() || undefined,
        privacy,
        parentTeamId: parentTeamId ? Number(parentTeamId) : undefined,
      });
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {team
              ? t('repository.orgsPage.editTeam', { name: team.name })
              : t('repository.orgsPage.newTeam')}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <FormErrorSummary errors={errors} />
          <span className="grid gap-1">
            <label htmlFor="github-team-name" className="text-xs text-muted-foreground">
              {t('repository.orgsPage.teamName')}
              <RequiredMark />
            </label>
            <Input
              id="github-team-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('repository.orgsPage.teamName')}
              aria-required="true"
              aria-invalid={errors.length > 0}
              aria-describedby={errors.length ? 'github-team-name-error' : undefined}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submit();
              }}
            />
            {errors.length > 0 && (
              <span id="github-team-name-error" className="text-xs text-destructive">
                {errors[0]?.message}
              </span>
            )}
          </span>
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t('repository.orgsPage.descriptionOptional')}
            aria-label={t('repository.orgsPage.teamDescription')}
            rows={3}
          />
          <span className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-muted-foreground">
              {t('repository.orgsPage.privacy')}
              <ChoiceSelect
                aria-label={t('repository.orgsPage.teamPrivacy')}
                className={selectClassName}
                value={privacy}
                onValueChange={(event) => setPrivacy(event as TeamPrivacy)}
              >
                <option value="closed">{t('repository.orgsPage.privacyClosed')}</option>
                <option value="secret">{t('repository.orgsPage.privacySecret')}</option>
              </ChoiceSelect>
            </label>
            {!team && teams.length ? (
              <label className="flex items-center gap-1.5 text-muted-foreground">
                {t('repository.orgsPage.parent')}
                <ChoiceSelect
                  aria-label={t('repository.orgsPage.parentTeam')}
                  className={selectClassName}
                  value={parentTeamId}
                  onValueChange={(event) => setParentTeamId(event)}
                >
                  <option value="">{t('repository.orgsPage.parentNone')}</option>
                  {teams.map((parent) => (
                    <option key={parent.id} value={parent.id}>
                      {parent.name}
                    </option>
                  ))}
                </ChoiceSelect>
              </label>
            ) : null}
          </span>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.cancel')}
          </Button>
          <Button disabled={pending} onClick={submit}>
            {pending
              ? t('repository.saving')
              : team
                ? t('repository.orgsPage.saveTeam')
                : t('repository.orgsPage.createTeam')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
