import type { FillPayload } from '@dockflow/plugin-keychain/functions/keychain-autofill';
import { otpCode } from '@dockflow/plugin-keychain/functions/keychain-otp';
import type {
  DecryptedItem,
  LoginPayload,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function buildFillPayload(item: DecryptedItem): FillPayload {
  const payload = item.payload as LoginPayload;
  let totp: string | null = null;
  if (payload.totp?.secret) {
    try {
      totp = otpCode(payload.totp);
    } catch (error) {
      ignoreCaughtError('compute totp code', error, 'an invalid TOTP secret yields no code');
      totp = null;
    }
  }
  return {
    itemId: item.record.id,
    title: item.record.title,
    username: item.record.username,
    password: payload.password,
    totp,
  };
}
