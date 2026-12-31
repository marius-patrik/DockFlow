import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { parentalPinErrors } from '@/lib/parental-pin-errors';
import { redactStreamUrl } from '@/lib/redact-stream-url';
import { useTRPC } from '@/lib/trpc';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';
import { VIDEO_PRIVACY_CATALOGUE } from '@/lib/video-privacy';

/**
 * Video slice 25 sidebar section (parity §28): network-fetch opt-in,
 * parental rating cap + PIN, watch-history clearing, redaction
 * preview and the privacy catalogue readout. Settings persist per
 * account through the shared settings system (profile video.json
 * layer can preset them); the PIN itself never leaves the server.
 */
export function VideoPrivacySection() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const networkFetch = useSetting<boolean>('video.networkMetadataFetch');
  const ratingCap = useSetting<string>('video.parentalRatingCap');
  const [pin, setPin] = useState('');
  const [pinSubmitted, setPinSubmitted] = useState(false);
  const [preview, setPreview] = useState('');
  const pinStatus = useQuery(trpc.video.parentalPinStatus.queryOptions());
  const invalidatePin = () =>
    queryClient.invalidateQueries({ queryKey: trpc.video.parentalPinStatus.queryKey() });
  const setPinMutation = useMutation(
    trpc.video.parentalPinSet.mutationOptions({
      onSuccess: () => {
        setPin('');
        fireAndForget('invalidate video parental pin status', invalidatePin());
        toast.add({ type: 'success', title: t('video.privacy.pinIsSet') });
      },
      onError: (error) => toast.add({ type: 'error', title: error.message }),
    }),
  );
  const verifyPinMutation = useMutation(
    trpc.video.parentalPinVerify.mutationOptions({
      onSuccess: (result) =>
        result.verified
          ? toast.add({ type: 'success', title: t('video.privacy.pinVerified') })
          : toast.add({ type: 'error', title: t('video.privacy.pinWrong') }),
      onError: (error) => toast.add({ type: 'error', title: error.message }),
    }),
  );
  const clearPinMutation = useMutation(
    trpc.video.parentalPinClear.mutationOptions({
      onSuccess: (result) => {
        if (result.cleared) {
          setPin('');
          fireAndForget('invalidate video parental pin status', invalidatePin());
          toast.add({ type: 'success', title: t('video.privacy.pinNotSet') });
        } else {
          toast.add({ type: 'error', title: t('video.privacy.pinWrong') });
        }
      },
      onError: (error) => toast.add({ type: 'error', title: error.message }),
    }),
  );
  const clearHistoryMutation = useMutation(
    trpc.video.clearWatchHistory.mutationOptions({
      onSuccess: (result) =>
        toast.add({
          type: 'success',
          title: t('video.privacy.historyCleared', { count: result.cleared }),
        }),
      onError: (error) => toast.add({ type: 'error', title: error.message }),
    }),
  );
  const pinErrors = pinSubmitted
    ? parentalPinErrors({
        pin,
        label: t('video.privacy.pin'),
        message: t('video.privacy.pinTooShort'),
      })
    : [];
  const submitPin = (mutate: (variables: { pin: string }) => void) => {
    setPinSubmitted(true);
    const errors = parentalPinErrors({
      pin,
      label: t('video.privacy.pin'),
      message: t('video.privacy.pinTooShort'),
    });
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    mutate({ pin });
  };
  return (
    <section aria-label={t('video.privacy.title')} className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <ShieldCheck className="size-4" /> {t('video.privacy.title')}
      </div>
      <label className="flex items-center gap-2 text-xs">
        <Checkbox
          checked={networkFetch === true}
          onCheckedChange={(event) => updateSettingsValues({ 'video.networkMetadataFetch': event })}
        />
        {t('video.privacy.networkFetch')}
      </label>
      <p className="text-xs text-muted-foreground">{t('video.privacy.networkFetchHint')}</p>
      <label className="flex items-center justify-between gap-2 text-xs">
        {t('video.privacy.ratingCap')}
        <ChoiceSelect
          aria-label={t('video.privacy.ratingCap')}
          className="h-7 rounded-md border bg-background px-1 text-xs"
          value={ratingCap ?? 'off'}
          onValueChange={(event) => updateSettingsValues({ 'video.parentalRatingCap': event })}
        >
          <option value="off">Off</option>
          <option value="g">G</option>
          <option value="pg">PG</option>
          <option value="pg13">PG-13</option>
          <option value="r">R</option>
        </ChoiceSelect>
      </label>
      <p className="text-xs text-muted-foreground">
        {pinStatus.data?.pinSet ? t('video.privacy.pinIsSet') : t('video.privacy.pinNotSet')}
      </p>
      <FormErrorSummary errors={pinErrors} />
      <label className="grid gap-0.5" htmlFor="video-privacy-pin">
        <span className="text-xs text-muted-foreground">
          {t('video.privacy.pin')}
          <RequiredMark />
        </span>
        <Input
          id="video-privacy-pin"
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 8))}
          onKeyDown={(event) =>
            event.key === 'Enter' && submitPin((variables) => setPinMutation.mutate(variables))
          }
          placeholder={t('video.privacy.pin')}
          aria-required
          aria-invalid={pinErrors[0] ? true : undefined}
          aria-describedby={pinErrors[0] ? 'video-privacy-pin-error' : undefined}
          inputMode="numeric"
          type="password"
          className="h-7 text-xs"
        />
        {pinErrors[0] ? (
          <span id="video-privacy-pin-error" className="text-xs text-destructive">
            {pinErrors[0].message}
          </span>
        ) : null}
      </label>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={setPinMutation.isPending}
          onClick={() => submitPin((variables) => setPinMutation.mutate(variables))}
        >
          {t('video.privacy.pinSet')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={verifyPinMutation.isPending}
          onClick={() => submitPin((variables) => verifyPinMutation.mutate(variables))}
        >
          {t('video.privacy.pinVerify')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={clearPinMutation.isPending}
          onClick={() => submitPin((variables) => clearPinMutation.mutate(variables))}
        >
          {t('video.privacy.pinClear')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={clearHistoryMutation.isPending}
          onClick={() => clearHistoryMutation.mutate()}
        >
          {t('video.privacy.clearHistory')}
        </Button>
      </div>
      <Input
        value={preview}
        onChange={(event) => setPreview(event.target.value)}
        placeholder={t('video.privacy.redactPreview')}
        aria-label={t('video.privacy.redactPreview')}
        className="h-7 text-xs"
      />
      {preview ? (
        <p className="break-all text-xs text-muted-foreground">{redactStreamUrl(preview)}</p>
      ) : null}
      {VIDEO_PRIVACY_CATALOGUE.map((entry) => (
        <p key={entry.surface} className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{entry.surface}:</span> {entry.mechanism}
        </p>
      ))}
    </section>
  );
}
