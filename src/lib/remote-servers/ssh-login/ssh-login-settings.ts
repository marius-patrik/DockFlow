/**
 * Adjustable client-side SSH-login settings (host-shell slice).
 *
 * Every knob a runner needs is here with a safe default; nothing is
 * hardcoded to one server and no field can hold a secret. Passwords
 * and passphrases stay in the OS prompt / SSH agent / OS keychain:
 * a persisted blob that tries to carry one has that key rejected
 * (reported, never silently kept).
 */
export type SshHostKeyPolicy = 'ask' | 'accept-new' | 'yes';

export interface SshLoginSettings {
  /** OpenSSH ConnectTimeout, seconds. */
  connectTimeoutSec: number;
  /** OpenSSH ServerAliveInterval, seconds; 0 disables keepalives. */
  serverAliveIntervalSec: number;
  /** OpenSSH ServerAliveCountMax. */
  serverAliveCountMax: number;
  /** Local end of the ssh -L forward (tunnel plans). */
  localForwardPort: number;
  /** Remote loopback port; null derives it from the entry origin. */
  remotePort: number | null;
  /** 'ask' = TOFU fingerprint confirmation (default). */
  strictHostKeyChecking: SshHostKeyPolicy;
  /** Restrict auth to the configured identity file. */
  identitiesOnly: boolean;
  /** Agent forwarding; off unless the user turns it on per server. */
  forwardAgent: boolean;
}

export const DEFAULT_SSH_LOGIN_SETTINGS: SshLoginSettings = {
  connectTimeoutSec: 10,
  serverAliveIntervalSec: 15,
  serverAliveCountMax: 3,
  localForwardPort: 15173,
  remotePort: null,
  strictHostKeyChecking: 'ask',
  identitiesOnly: false,
  forwardAgent: false,
};

const SECRET_KEY = /pass(word|phrase)?|secret|token|private_?key|credential/i;

function intIn(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

export interface NormalizedSshLoginSettings {
  settings: SshLoginSettings;
  /** Keys dropped because they named secret material. */
  rejectedSecretKeys: string[];
}

/** Junk-tolerant boundary parse for persisted/imported settings. */
export function normalizeSshLoginSettings(value: unknown): NormalizedSshLoginSettings {
  const defaults = DEFAULT_SSH_LOGIN_SETTINGS;
  if (!value || typeof value !== 'object') {
    return { settings: { ...defaults }, rejectedSecretKeys: [] };
  }
  const record = value as Record<string, unknown>;
  const rejectedSecretKeys = Object.keys(record).filter((key) => SECRET_KEY.test(key));
  const policy = record.strictHostKeyChecking;
  return {
    rejectedSecretKeys,
    settings: {
      connectTimeoutSec: intIn(record.connectTimeoutSec, 1, 120, defaults.connectTimeoutSec),
      serverAliveIntervalSec: intIn(
        record.serverAliveIntervalSec,
        0,
        300,
        defaults.serverAliveIntervalSec,
      ),
      serverAliveCountMax: intIn(record.serverAliveCountMax, 0, 10, defaults.serverAliveCountMax),
      localForwardPort: intIn(record.localForwardPort, 1, 65535, defaults.localForwardPort),
      remotePort: record.remotePort == null ? null : intIn(record.remotePort, 1, 65535, 0) || null,
      strictHostKeyChecking:
        policy === 'accept-new' || policy === 'yes' || policy === 'ask'
          ? policy
          : defaults.strictHostKeyChecking,
      identitiesOnly: record.identitiesOnly === true,
      forwardAgent: record.forwardAgent === true,
    },
  };
}
