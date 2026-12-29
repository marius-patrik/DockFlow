/**
 * Turns a finished OpenSSH bootstrap run into a typed result the
 * session state machine can act on. Raw stderr is never echoed back
 * (it carries local paths); only the failure kind and, for host-key
 * states, the presented SHA256 fingerprint survive.
 */
export type SshLoginFailureKind =
  | 'host-key-mismatch'
  | 'host-key-unknown'
  | 'auth-denied'
  | 'forward-bind-failed'
  | 'connection-refused'
  | 'dns-failed'
  | 'timeout'
  | 'handshake-failed'
  | 'unknown';

export type SshLoginResult =
  | { status: 'ok'; verifiedUsername: string | null }
  | {
      status: 'error';
      kind: SshLoginFailureKind;
      /** Presented host-key fingerprint, when OpenSSH printed one. */
      fingerprint: string | null;
      /** Retrying unchanged could plausibly succeed. */
      retryable: boolean;
    };

const FINGERPRINT = /SHA256:[A-Za-z0-9+/]{20,}={0,2}/;
const SAFE_USERNAME = /^[A-Za-z0-9._-]{1,64}$/;

const PATTERNS: { kind: SshLoginFailureKind; retryable: boolean; match: RegExp }[] = [
  // Mismatch first: it is a hard stop, never a TOFU prompt.
  {
    kind: 'host-key-mismatch',
    retryable: false,
    match: /REMOTE HOST IDENTIFICATION HAS CHANGED|Host key verification failed/i,
  },
  {
    kind: 'host-key-unknown',
    retryable: false,
    match: /authenticity of host .* can't be established/i,
  },
  {
    kind: 'forward-bind-failed',
    retryable: true,
    match: /cannot listen to port|bind .*Address already in use|channel_setup_fwd_listener/i,
  },
  { kind: 'auth-denied', retryable: false, match: /Permission denied/i },
  {
    kind: 'dns-failed',
    retryable: true,
    match: /Could not resolve hostname|Name or service not known|nodename nor servname/i,
  },
  {
    kind: 'timeout',
    retryable: true,
    match: /Connection timed out|Operation timed out|connect to host .* port \d+: .*timed out/i,
  },
  {
    kind: 'connection-refused',
    retryable: true,
    match: /Connection refused|No route to host|Network is unreachable/i,
  },
  {
    kind: 'handshake-failed',
    retryable: true,
    match: /kex_exchange_identification|Connection closed by|Connection reset by/i,
  },
];

export function classifySshLoginResult(input: {
  exitCode: number;
  stdout: string;
  stderr: string;
}): SshLoginResult {
  if (input.exitCode === 0) {
    const firstLine = input.stdout.trim().split(/\r?\n/)[0]?.trim() ?? '';
    return {
      status: 'ok',
      verifiedUsername: SAFE_USERNAME.test(firstLine) ? firstLine : null,
    };
  }
  const fingerprint = input.stderr.match(FINGERPRINT)?.[0] ?? null;
  for (const pattern of PATTERNS) {
    if (pattern.match.test(input.stderr)) {
      // A bare "Host key verification failed" with an authenticity
      // prompt is the unknown-key path, not a changed key.
      if (
        pattern.kind === 'host-key-mismatch' &&
        !/REMOTE HOST IDENTIFICATION HAS CHANGED/i.test(input.stderr) &&
        /authenticity of host/i.test(input.stderr)
      ) {
        continue;
      }
      return { status: 'error', kind: pattern.kind, fingerprint, retryable: pattern.retryable };
    }
  }
  return { status: 'error', kind: 'unknown', fingerprint, retryable: false };
}
