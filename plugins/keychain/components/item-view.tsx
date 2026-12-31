import type {
  CardPayload,
  DecryptedItem,
  IdentityPayload,
  KeyPayload,
  LoginPayload,
  NotePayload,
  OtpPayload,
  OtpSecretConfig,
  PasskeyPayload,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import { useTranslation } from 'react-i18next';
import { OtpCodeView } from './otp-code-view';
import { SecretField } from './secret-field';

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
