import { FormErrorSummary, focusFormField } from '@dockflow/lib/components/FormErrorSummary';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Label } from '@dockflow/lib/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@dockflow/lib/components/ui/select';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { parseOtpInput } from '@dockflow/plugin-keychain/functions/keychain-otp';
import type { OtpSecretConfig } from '@dockflow/plugin-keychain/functions/keychain-types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EditField } from './fields';
import { OtpCodeView, OtpQrTools } from './otp-code';
import { OtpTestCode } from './otp-test-code';

/** OTP secret sub-editor shared by login TOTP and standalone OTP items. */
export function OtpConfigEditor({
  config,
  onChange,
}: {
  config: OtpSecretConfig;
  onChange: (config: OtpSecretConfig) => void;
}) {
  const { t } = useTranslation();
  const [paste, setPaste] = useState('');
  const [pasteSubmitted, setPasteSubmitted] = useState(false);
  const pasteLabel = t('keychain.otp.pasteUri', { defaultValue: 'Or paste an otpauth:// URI' });
  const pasteErrors = pasteSubmitted
    ? collectFormErrors([
        {
          fieldId: 'keychain-otp-paste-uri',
          label: pasteLabel,
          message: !paste.trim()
            ? t('formFieldRequired')
            : parseOtpInput(paste)
              ? null
              : t('keychain.otp.invalidUri', {
                  defaultValue: 'That is not a valid otpauth:// URI or base32 secret.',
                }),
        },
      ])
    : [];
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-2.5">
      <span className="text-xs font-medium">
        {t('keychain.otp.settings', { defaultValue: 'One-time password (TOTP/HOTP)' })}
      </span>
      <EditField
        label={t('keychain.otp.secret', { defaultValue: 'Secret (base32)' })}
        value={config.secret}
        mono
        onChange={(secret) => onChange({ ...config, secret })}
      />
      <div className="grid grid-cols-2 gap-2">
        <EditField
          label={t('keychain.otp.issuer', { defaultValue: 'Issuer' })}
          value={config.issuer}
          onChange={(issuer) => onChange({ ...config, issuer })}
        />
        <EditField
          label={t('keychain.otp.label', { defaultValue: 'Account label' })}
          value={config.label}
          onChange={(label) => onChange({ ...config, label })}
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="keychain-otp-kind" className="text-xs text-muted-foreground">
            {t('keychain.otp.kind', { defaultValue: 'Type' })}
          </Label>
          <Select
            value={config.kind}
            onValueChange={(next) => {
              if (next) onChange({ ...config, kind: next as OtpSecretConfig['kind'] });
            }}
          >
            <SelectTrigger id="keychain-otp-kind" className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="totp">TOTP</SelectItem>
              <SelectItem value="hotp">HOTP</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="keychain-otp-algorithm" className="text-xs text-muted-foreground">
            {t('keychain.otp.algorithm', { defaultValue: 'Algorithm' })}
          </Label>
          <Select
            value={config.algorithm}
            onValueChange={(next) => {
              if (next) onChange({ ...config, algorithm: next as OtpSecretConfig['algorithm'] });
            }}
          >
            <SelectTrigger id="keychain-otp-algorithm" className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SHA1">SHA-1</SelectItem>
              <SelectItem value="SHA256">SHA-256</SelectItem>
              <SelectItem value="SHA512">SHA-512</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {/* Shared NumericInput (UX phase 35): only valid clamped
            values commit; clearing never commits a fallback. */}
        <div className="flex flex-col gap-1">
          <Label htmlFor="keychain-otp-digits" className="text-xs text-muted-foreground">
            {t('keychain.otp.digits', { defaultValue: 'Digits' })}
          </Label>
          <NumericInput
            id="keychain-otp-digits"
            value={config.digits}
            min={4}
            max={10}
            step={1}
            className="h-8"
            onChange={(digits) => onChange({ ...config, digits })}
          />
        </div>
      </div>
      {config.kind === 'totp' ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="keychain-otp-period" className="text-xs text-muted-foreground">
            {t('keychain.otp.period', { defaultValue: 'Period (seconds)' })}
          </Label>
          <NumericInput
            id="keychain-otp-period"
            value={config.period}
            min={5}
            max={300}
            step={1}
            unit="s"
            className="h-8"
            onChange={(period) => onChange({ ...config, period })}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <Label htmlFor="keychain-otp-counter" className="text-xs text-muted-foreground">
            {t('keychain.otp.counter', { defaultValue: 'Counter' })}
          </Label>
          <NumericInput
            id="keychain-otp-counter"
            value={config.counter}
            min={0}
            step={1}
            className="h-8"
            onChange={(counter) => onChange({ ...config, counter })}
          />
        </div>
      )}
      <FormErrorSummary errors={pasteErrors} />
      <div className="flex items-end gap-1.5">
        <div className="min-w-0 flex-1">
          <EditField
            id="keychain-otp-paste-uri"
            label={pasteLabel}
            value={paste}
            mono
            required
            invalid={pasteErrors.length > 0}
            describedBy={pasteErrors.length > 0 ? 'keychain-otp-paste-uri-error' : undefined}
            placeholder="otpauth://totp/…"
            onChange={setPaste}
          />
          {pasteErrors[0] ? (
            <p id="keychain-otp-paste-uri-error" className="mt-1 text-xs text-destructive">
              {pasteErrors[0].message}
            </p>
          ) : null}
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-8"
          onClick={() => {
            setPasteSubmitted(true);
            const parsed = parseOtpInput(paste);
            if (!parsed) {
              focusFormField('keychain-otp-paste-uri');
              return;
            }
            onChange(parsed);
            setPaste('');
            setPasteSubmitted(false);
          }}
        >
          {t('keychain.otp.applyUri', { defaultValue: 'Apply' })}
        </Button>
      </div>
      <OtpQrTools config={config} onScanned={onChange} />
      {config.secret ? <OtpCodeView config={config} clipboardClearSeconds={30} /> : null}
      {config.secret ? <OtpTestCode config={config} /> : null}
    </div>
  );
}
