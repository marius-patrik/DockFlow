import { REMOTE_COMMANDS } from './video-and-more';

export function validateRemoteCommand(command: string, expiresAt: number, now = Date.now()) {
  if (now > expiresAt) return { ok: false, reason: 'pairing code expired' };
  if (!(REMOTE_COMMANDS as readonly string[]).includes(command))
    return { ok: false, reason: `command not allowed: ${command}` };
  return { ok: true, reason: '' };
}
