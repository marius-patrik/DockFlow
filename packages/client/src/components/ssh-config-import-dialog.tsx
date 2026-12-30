import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { useTRPC } from '@/lib/trpc';

/** Paste-your-config import dialog, shared by Remote and host management. */
export function SshConfigImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [configText, setConfigText] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'ssh-identity-import-config',
            label: t('sshIdentity.config'),
            value: configText,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const importConfig = useMutation(
    trpc.hosts.importSshConfig.mutationOptions({
      onSuccess: (result) => {
        fireAndForget(
          'invalidate hosts queries',
          queryClient.invalidateQueries(trpc.hosts.pathFilter()),
        );
        toast.add({ title: t('sshIdentity.imported', { count: result.imported }) });
        onOpenChange(false);
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('hosts.importConfig')}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">{t('sshIdentity.description')}</p>
          <FormErrorSummary errors={errors} />
          <label htmlFor="ssh-identity-import-config" className="grid min-w-0 gap-1 text-xs">
            <span>
              {t('sshIdentity.config')}
              <RequiredMark />
            </span>
            <Textarea
              id="ssh-identity-import-config"
              aria-label={t('sshIdentity.config')}
              aria-required
              aria-invalid={errors.length > 0 || undefined}
              aria-describedby={errors.length > 0 ? 'ssh-identity-import-config-error' : undefined}
              placeholder={t('sshIdentity.configPlaceholder')}
              value={configText}
              onChange={(event) => setConfigText(event.target.value)}
              rows={10}
              className="w-full min-w-0 font-mono text-xs"
            />
            {errors[0] ? (
              <span id="ssh-identity-import-config-error" className="text-destructive">
                {errors[0].message}
              </span>
            ) : null}
          </label>
        </div>
        <DialogFooter>
          <Button
            disabled={importConfig.isPending}
            onClick={() => {
              setSubmitted(true);
              const nextErrors = validateRequiredText(
                [
                  {
                    fieldId: 'ssh-identity-import-config',
                    label: t('sshIdentity.config'),
                    value: configText,
                  },
                ],
                t('formFieldRequired'),
              );
              const first = firstFormErrorFieldId(nextErrors);
              if (first) {
                focusFormField(first);
                return;
              }
              importConfig.mutate({ configText });
            }}
          >
            {t('sshIdentity.importConfig')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
