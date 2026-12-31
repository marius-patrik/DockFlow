import { SSH_KEY_NAME } from './user-ssh-dir';

export function validateSshKeyName(name: string): string {
  const value = name.trim();
  if (!SSH_KEY_NAME.test(value) || value.endsWith('.pub') || value.includes('..')) {
    throw new Error(
      `ssh key name must be 1-64 characters of letters, digits, dot, dash or underscore, got: ${JSON.stringify(name)}`,
    );
  }
  return value;
}
