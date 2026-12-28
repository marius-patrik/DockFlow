import { Dices } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormErrorSummary, focusFormField } from '@/components/FormErrorSummary';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { defaultOtpConfig, parseOtpInput } from '@/lib/keychain-otp';
import type {
  CardPayload,
  DecryptedItem,
  IdentityPayload,
  ItemPayload,
  KeychainItemType,
  KeyPayload,
  LoginPayload,
  NotePayload,
  OtpPayload,
  OtpSecretConfig,
  PasskeyPayload,
} from '@/lib/keychain-types';
import { BreachWarning } from './breach-warning';
import { CreationGuidance } from './creation-guidance';
import { EditField, EditTextArea, SecretField, StrengthMeter } from './fields';
import { OtpCodeView, OtpQrTools } from './otp-code';
import { OtpTestCode } from './otp-test-code';
import { PasswordGeneratorDialog } from './password-generator';

/** Editable draft of an item (metadata + decrypted payload). */
export interface ItemDraft {
  id: string;
  type: KeychainItemType;
  title: string;
  username: string;
  urls: string[];
  folder: string;
  tags: string[];
  favourite: boolean;
  payload: ItemPayload;
  isNew: boolean;
}

export function draftFromItem(item: DecryptedItem): ItemDraft {
  return {
    id: item.record.id,
    type: item.record.type,
    title: item.record.title,
    username: item.record.username,
    urls: [...item.record.urls],
    folder: item.record.folder,
    tags: [...item.record.tags],
    favourite: item.record.favourite,
    payload: structuredClone(item.payload),
    isNew: false,
  };
}

/** OTP secret sub-editor shared by login TOTP and standalone OTP items. */
function OtpConfigEditor({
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
          <Label className="text-xs text-muted-foreground">
            {t('keychain.otp.kind', { defaultValue: 'Type' })}
          </Label>
          <Select
            value={config.kind}
            onValueChange={(next) => {
              if (next) onChange({ ...config, kind: next as OtpSecretConfig['kind'] });
            }}
          >
            <SelectTrigger className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="totp">TOTP</SelectItem>
              <SelectItem value="hotp">HOTP</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground">
            {t('keychain.otp.algorithm', { defaultValue: 'Algorithm' })}
          </Label>
          <Select
            value={config.algorithm}
            onValueChange={(next) => {
              if (next) onChange({ ...config, algorithm: next as OtpSecretConfig['algorithm'] });
            }}
          >
            <SelectTrigger className="h-8 w-full">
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

/** Detail editor form for one item draft. */
export function ItemEditor({
  draft,
  onChange,
  clipboardClearSeconds,
  onCheckBreach,
}: {
  draft: ItemDraft;
  onChange: (draft: ItemDraft) => void;
  clipboardClearSeconds: number;
  onCheckBreach?: (password: string) => Promise<number>;
}) {
  const { t } = useTranslation();
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const patch = (partial: Partial<ItemDraft>) => onChange({ ...draft, ...partial });
  const patchPayload = (partial: Record<string, unknown>) =>
    onChange({ ...draft, payload: { ...draft.payload, ...partial } as ItemPayload });

  const login = draft.payload as LoginPayload;
  const card = draft.payload as CardPayload;
  const identity = draft.payload as IdentityPayload;
  const note = draft.payload as NotePayload;
  const key = draft.payload as KeyPayload;
  const otp = draft.payload as OtpPayload;
  const passkey = draft.payload as PasskeyPayload;

  return (
    <div className="flex flex-col gap-3">
      {draft.isNew ? <CreationGuidance type={draft.type} /> : null}
      <EditField
        label={t('keychain.field.title', { defaultValue: 'Title' })}
        value={draft.title}
        onChange={(title) => patch({ title })}
      />
      {draft.type === 'login' || draft.type === 'identity' ? (
        <EditField
          label={t('keychain.field.username', { defaultValue: 'Username' })}
          value={draft.username}
          autoComplete="off"
          onChange={(username) => patch({ username })}
        />
      ) : null}
      {draft.type === 'login' ? (
        <>
          <div className="flex items-end gap-1.5">
            <div className="min-w-0 flex-1">
              <EditField
                label={t('keychain.field.password', { defaultValue: 'Password' })}
                value={login.password}
                mono
                autoComplete="off"
                onChange={(password) => patchPayload({ password })}
              />
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              onClick={() => setGeneratorOpen(true)}
            >
              <Dices className="size-3.5" />
              {t('keychain.generator.generate', { defaultValue: 'Generate' })}
            </Button>
          </div>
          <StrengthMeter password={login.password} />
          {onCheckBreach ? (
            <BreachWarning
              password={login.password}
              onCheck={onCheckBreach}
              onGenerate={() => setGeneratorOpen(true)}
            />
          ) : null}
          <EditTextArea
            label={t('keychain.field.urls', { defaultValue: 'Websites (one per line)' })}
            value={draft.urls.join('\n')}
            rows={2}
            mono
            onChange={(value) =>
              patch({
                urls: value
                  .split('\n')
                  .map((url) => url.trim())
                  .filter(Boolean),
              })
            }
          />
          <div className="flex items-center justify-between gap-3">
            <Label className="text-xs">
              {t('keychain.otp.enable', { defaultValue: 'One-time password' })}
            </Label>
            <Switch
              size="sm"
              checked={login.totp !== null}
              onCheckedChange={(checked) =>
                patchPayload({
                  totp: checked
                    ? defaultOtpConfig({ issuer: draft.title, label: draft.username })
                    : null,
                })
              }
            />
          </div>
          {login.totp ? (
            <OtpConfigEditor config={login.totp} onChange={(totp) => patchPayload({ totp })} />
          ) : null}
          <EditTextArea
            label={t('keychain.field.notes', { defaultValue: 'Notes' })}
            value={login.notes}
            onChange={(notes) => patchPayload({ notes })}
          />
        </>
      ) : null}
      {draft.type === 'otp' ? (
        <>
          <OtpConfigEditor config={otp.otp} onChange={(config) => patchPayload({ otp: config })} />
          <EditTextArea
            label={t('keychain.field.notes', { defaultValue: 'Notes' })}
            value={otp.notes}
            onChange={(notes) => patchPayload({ notes })}
          />
        </>
      ) : null}
      {draft.type === 'card' ? (
        <>
          <EditField
            label={t('keychain.field.cardholder', { defaultValue: 'Cardholder' })}
            value={card.cardholder}
            onChange={(cardholder) => patchPayload({ cardholder })}
          />
          <EditField
            label={t('keychain.field.cardNumber', { defaultValue: 'Card number' })}
            value={card.number}
            mono
            autoComplete="off"
            onChange={(number) => patchPayload({ number })}
          />
          <div className="grid grid-cols-3 gap-2">
            <EditField
              label={t('keychain.field.expiry', { defaultValue: 'Expiry (MM/YYYY)' })}
              value={card.expiry}
              onChange={(expiry) => patchPayload({ expiry })}
            />
            <EditField
              label={t('keychain.field.cvc', { defaultValue: 'CVC' })}
              value={card.cvc}
              mono
              onChange={(cvc) => patchPayload({ cvc })}
            />
            <EditField
              label={t('keychain.field.pin', { defaultValue: 'PIN' })}
              value={card.pin}
              mono
              onChange={(pin) => patchPayload({ pin })}
            />
          </div>
          <EditTextArea
            label={t('keychain.field.notes', { defaultValue: 'Notes' })}
            value={card.notes}
            onChange={(notes) => patchPayload({ notes })}
          />
        </>
      ) : null}
      {draft.type === 'identity' ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <EditField
              label={t('keychain.field.firstName', { defaultValue: 'First name' })}
              value={identity.firstName}
              onChange={(firstName) => patchPayload({ firstName })}
            />
            <EditField
              label={t('keychain.field.lastName', { defaultValue: 'Last name' })}
              value={identity.lastName}
              onChange={(lastName) => patchPayload({ lastName })}
            />
            <EditField
              label={t('keychain.field.email', { defaultValue: 'Email' })}
              value={identity.email}
              onChange={(email) => patchPayload({ email })}
            />
            <EditField
              label={t('keychain.field.phone', { defaultValue: 'Phone' })}
              value={identity.phone}
              onChange={(phone) => patchPayload({ phone })}
            />
          </div>
          <EditField
            label={t('keychain.field.address', { defaultValue: 'Address' })}
            value={identity.address}
            onChange={(address) => patchPayload({ address })}
          />
          <div className="grid grid-cols-3 gap-2">
            <EditField
              label={t('keychain.field.city', { defaultValue: 'City' })}
              value={identity.city}
              onChange={(city) => patchPayload({ city })}
            />
            <EditField
              label={t('keychain.field.postalCode', { defaultValue: 'Postal code' })}
              value={identity.postalCode}
              onChange={(postalCode) => patchPayload({ postalCode })}
            />
            <EditField
              label={t('keychain.field.country', { defaultValue: 'Country' })}
              value={identity.country}
              onChange={(country) => patchPayload({ country })}
            />
          </div>
          <EditField
            label={t('keychain.field.company', { defaultValue: 'Company' })}
            value={identity.company}
            onChange={(company) => patchPayload({ company })}
          />
          <EditTextArea
            label={t('keychain.field.notes', { defaultValue: 'Notes' })}
            value={identity.notes}
            onChange={(notes) => patchPayload({ notes })}
          />
        </>
      ) : null}
      {draft.type === 'note' ? (
        <EditTextArea
          label={t('keychain.field.body', { defaultValue: 'Secure note' })}
          value={note.body}
          rows={10}
          onChange={(body) => patchPayload({ body })}
        />
      ) : null}
      {draft.type === 'key' ? (
        <>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">
              {t('keychain.field.keyKind', { defaultValue: 'Key type' })}
            </Label>
            <Select
              value={key.kind}
              onValueChange={(next) => {
                if (next) patchPayload({ kind: next });
              }}
            >
              <SelectTrigger className="h-8 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="api">
                  {t('keychain.key.api', { defaultValue: 'API key / token' })}
                </SelectItem>
                <SelectItem value="ssh">
                  {t('keychain.key.ssh', { defaultValue: 'SSH key' })}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <EditTextArea
            label={
              key.kind === 'ssh'
                ? t('keychain.field.privateKey', { defaultValue: 'Private key' })
                : t('keychain.field.secret', { defaultValue: 'Secret' })
            }
            value={key.secret}
            rows={key.kind === 'ssh' ? 6 : 3}
            mono
            onChange={(secret) => patchPayload({ secret })}
          />
          {key.kind === 'ssh' ? (
            <>
              <EditTextArea
                label={t('keychain.field.publicKey', { defaultValue: 'Public key' })}
                value={key.publicKey}
                rows={3}
                mono
                onChange={(publicKey) => patchPayload({ publicKey })}
              />
              <EditField
                label={t('keychain.field.passphrase', { defaultValue: 'Passphrase' })}
                value={key.passphrase}
                mono
                autoComplete="off"
                onChange={(passphrase) => patchPayload({ passphrase })}
              />
            </>
          ) : null}
          <EditTextArea
            label={t('keychain.field.notes', { defaultValue: 'Notes' })}
            value={key.notes}
            onChange={(notes) => patchPayload({ notes })}
          />
        </>
      ) : null}
      {draft.type === 'passkey' ? (
        <>
          <p className="text-xs text-muted-foreground">
            {t('keychain.passkey.editorHint', {
              defaultValue:
                'Passkeys are created from the browser sign-in flow; here you can rename or annotate this credential. The private key never leaves the encrypted vault.',
            })}
          </p>
          <EditField
            label={t('keychain.field.rpId', { defaultValue: 'Relying party (domain)' })}
            value={passkey.rpId}
            mono
            onChange={(rpId) => patchPayload({ rpId })}
          />
          <EditTextArea
            label={t('keychain.field.notes', { defaultValue: 'Notes' })}
            value={passkey.notes}
            onChange={(notes) => patchPayload({ notes })}
          />
        </>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <EditField
          label={t('keychain.field.folder', { defaultValue: 'Folder' })}
          value={draft.folder}
          onChange={(folder) => patch({ folder })}
        />
        <EditField
          label={t('keychain.field.tags', { defaultValue: 'Tags (comma separated)' })}
          value={draft.tags.join(', ')}
          onChange={(value) =>
            patch({
              tags: value
                .split(',')
                .map((tag) => tag.trim())
                .filter(Boolean),
            })
          }
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <Label className="text-xs">
          {t('keychain.field.favourite', { defaultValue: 'Favourite' })}
        </Label>
        <Switch
          size="sm"
          checked={draft.favourite}
          onCheckedChange={(favourite) => patch({ favourite })}
        />
      </div>

      <PasswordGeneratorDialog
        open={generatorOpen}
        onOpenChange={setGeneratorOpen}
        clipboardClearSeconds={clipboardClearSeconds}
        onUse={(password) => patchPayload({ password })}
      />
    </div>
  );
}

/** Read-only detail view for one decrypted item. */
export function ItemView({
  item,
  clipboardClearSeconds,
  onAdvanceHotp,
}: {
  item: DecryptedItem;
  clipboardClearSeconds: number;
  onAdvanceHotp?: (item: DecryptedItem, nextCounter: number) => void;
}) {
  const { t } = useTranslation();
  const { record, payload } = item;
  const field = (label: string, value: string, secret = false, mono = false) => (
    <SecretField
      key={label}
      label={label}
      value={value}
      secret={secret}
      mono={mono}
      clipboardClearSeconds={clipboardClearSeconds}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      {record.username
        ? field(t('keychain.field.username', { defaultValue: 'Username' }), record.username)
        : null}
      {record.type === 'login' ? (
        <>
          {field(
            t('keychain.field.password', { defaultValue: 'Password' }),
            (payload as LoginPayload).password,
            true,
            true,
          )}
          {(payload as LoginPayload).totp?.secret ? (
            <OtpCodeView
              config={(payload as LoginPayload).totp as OtpSecretConfig}
              clipboardClearSeconds={clipboardClearSeconds}
              onAdvance={onAdvanceHotp ? (counter) => onAdvanceHotp(item, counter) : undefined}
            />
          ) : null}
          {record.urls.map((url) =>
            field(t('keychain.field.website', { defaultValue: 'Website' }), url),
          )}
          {field(
            t('keychain.field.notes', { defaultValue: 'Notes' }),
            (payload as LoginPayload).notes,
          )}
        </>
      ) : null}
      {record.type === 'otp' ? (
        <>
          <OtpCodeView
            config={(payload as OtpPayload).otp}
            clipboardClearSeconds={clipboardClearSeconds}
            onAdvance={onAdvanceHotp ? (counter) => onAdvanceHotp(item, counter) : undefined}
          />
          {field(
            t('keychain.field.notes', { defaultValue: 'Notes' }),
            (payload as OtpPayload).notes,
          )}
        </>
      ) : null}
      {record.type === 'passkey' ? (
        <>
          {field(
            t('keychain.field.rpId', { defaultValue: 'Relying party (domain)' }),
            (payload as PasskeyPayload).rpId,
            false,
            true,
          )}
          {field(
            t('keychain.field.account', { defaultValue: 'Account' }),
            (payload as PasskeyPayload).userName,
          )}
          {field(
            t('keychain.field.credentialId', { defaultValue: 'Credential ID' }),
            (payload as PasskeyPayload).credentialId,
            false,
            true,
          )}
          {field(
            t('keychain.field.signCount', { defaultValue: 'Sign count' }),
            String((payload as PasskeyPayload).counter),
          )}
          {field(
            t('keychain.field.notes', { defaultValue: 'Notes' }),
            (payload as PasskeyPayload).notes,
          )}
        </>
      ) : null}
      {record.type === 'card' ? (
        <>
          {field(
            t('keychain.field.cardholder', { defaultValue: 'Cardholder' }),
            (payload as CardPayload).cardholder,
          )}
          {field(
            t('keychain.field.cardNumber', { defaultValue: 'Card number' }),
            (payload as CardPayload).number,
            true,
            true,
          )}
          {field(
            t('keychain.field.expiry', { defaultValue: 'Expiry (MM/YYYY)' }),
            (payload as CardPayload).expiry,
          )}
          {field(
            t('keychain.field.cvc', { defaultValue: 'CVC' }),
            (payload as CardPayload).cvc,
            true,
            true,
          )}
          {field(
            t('keychain.field.pin', { defaultValue: 'PIN' }),
            (payload as CardPayload).pin,
            true,
            true,
          )}
          {field(
            t('keychain.field.notes', { defaultValue: 'Notes' }),
            (payload as CardPayload).notes,
          )}
        </>
      ) : null}
      {record.type === 'identity' ? (
        <>
          {field(
            t('keychain.field.name', { defaultValue: 'Name' }),
            [(payload as IdentityPayload).firstName, (payload as IdentityPayload).lastName]
              .filter(Boolean)
              .join(' '),
          )}
          {field(
            t('keychain.field.email', { defaultValue: 'Email' }),
            (payload as IdentityPayload).email,
          )}
          {field(
            t('keychain.field.phone', { defaultValue: 'Phone' }),
            (payload as IdentityPayload).phone,
          )}
          {field(
            t('keychain.field.address', { defaultValue: 'Address' }),
            (payload as IdentityPayload).address,
          )}
          {field(
            t('keychain.field.city', { defaultValue: 'City' }),
            [
              (payload as IdentityPayload).postalCode,
              (payload as IdentityPayload).city,
              (payload as IdentityPayload).country,
            ]
              .filter(Boolean)
              .join(' '),
          )}
          {field(
            t('keychain.field.company', { defaultValue: 'Company' }),
            (payload as IdentityPayload).company,
          )}
          {field(
            t('keychain.field.notes', { defaultValue: 'Notes' }),
            (payload as IdentityPayload).notes,
          )}
        </>
      ) : null}
      {record.type === 'note'
        ? field(
            t('keychain.field.body', { defaultValue: 'Secure note' }),
            (payload as NotePayload).body,
            true,
          )
        : null}
      {record.type === 'key' ? (
        <>
          {field(
            (payload as KeyPayload).kind === 'ssh'
              ? t('keychain.field.privateKey', { defaultValue: 'Private key' })
              : t('keychain.field.secret', { defaultValue: 'Secret' }),
            (payload as KeyPayload).secret,
            true,
            true,
          )}
          {field(
            t('keychain.field.publicKey', { defaultValue: 'Public key' }),
            (payload as KeyPayload).publicKey,
            false,
            true,
          )}
          {field(
            t('keychain.field.passphrase', { defaultValue: 'Passphrase' }),
            (payload as KeyPayload).passphrase,
            true,
            true,
          )}
          {field(
            t('keychain.field.notes', { defaultValue: 'Notes' }),
            (payload as KeyPayload).notes,
          )}
        </>
      ) : null}
      {record.folder
        ? field(t('keychain.field.folder', { defaultValue: 'Folder' }), record.folder)
        : null}
      {record.tags.length > 0
        ? field(t('keychain.field.tags', { defaultValue: 'Tags' }), record.tags.join(', '))
        : null}
    </div>
  );
}
