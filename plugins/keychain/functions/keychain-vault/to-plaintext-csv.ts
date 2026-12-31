import type { DecryptedItem, LoginPayload } from '../keychain-types';
import { csvCell } from './csv-cell';

/**
 * Plaintext CSV export (logins + OTP secrets). The UI must warn before
 * calling this — the file is unencrypted.
 */
export function toPlaintextCsv(items: DecryptedItem[]): string {
  const header = 'name,username,password,url,notes,totp,folder,favorite';
  const lines = items
    .filter((item) => !item.record.trashedAt)
    .map((item) => {
      const payload = item.payload as LoginPayload;
      const totp =
        item.record.type === 'login' && payload.totp
          ? payload.totp.secret
          : item.record.type === 'otp'
            ? (item.payload as { otp: { secret: string } }).otp.secret
            : '';
      return [
        item.record.title,
        item.record.username,
        item.record.type === 'login' ? payload.password : '',
        item.record.urls[0] ?? '',
        'notes' in item.payload ? String(item.payload.notes ?? '') : '',
        totp,
        item.record.folder,
        item.record.favourite ? '1' : '0',
      ]
        .map(csvCell)
        .join(',');
    });
  return [header, ...lines].join('\n');
}
