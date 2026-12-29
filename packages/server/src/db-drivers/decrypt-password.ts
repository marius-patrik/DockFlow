import { createDecipheriv } from 'node:crypto';
import { encryptionKey } from './encryption-key';

export function decryptPassword(stored: string): string {
  const [iv, tag, data] = stored.split('.');
  if (!iv || !tag || !data) throw new Error('Invalid encrypted password format');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString(
    'utf8',
  );
}
