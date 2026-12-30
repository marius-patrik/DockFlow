import { SSH_CONFIG_MAX_BYTES } from './user-ssh-dir';

/**
 * Validate an account-supplied ssh config. `Include` is refused: it
 * would pull files from the server filesystem into the account's
 * config. Everything else is the account's own OpenSSH config.
 */
export function validateSshConfigText(text: string): string {
  if (Buffer.byteLength(text, 'utf8') > SSH_CONFIG_MAX_BYTES) {
    throw new Error(`ssh config exceeds ${SSH_CONFIG_MAX_BYTES} bytes`);
  }
  const lines = text.split('\n');
  for (const [index, line] of lines.entries()) {
    if (/^\s*include[\s=]/i.test(line)) {
      throw new Error(
        `ssh config line ${index + 1}: Include is not allowed in an account config; ` +
          'paste the included hosts directly',
      );
    }
  }
  return text.endsWith('\n') || text === '' ? text : `${text}\n`;
}
