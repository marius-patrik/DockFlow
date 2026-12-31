import { SECRET_KEY } from './settings-history-types';

export function isSecretSettingKey(key: string): boolean {
  return SECRET_KEY.test(key);
}
