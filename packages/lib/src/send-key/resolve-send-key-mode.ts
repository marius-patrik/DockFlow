import type { SendKeyMode } from './send-key-types';

/** Junk-tolerant: anything but the deliberate mode is stock Enter. */
export function resolveSendKeyMode(value: unknown): SendKeyMode {
  return value === 'mod-enter' ? 'mod-enter' : 'enter';
}
