import type { SshHostKeyPolicy } from './ssh-login-settings';

/**
 * TOFU host-key decision for one server entry. A changed key is
 * always rejected — even if the user clicked confirm — until the
 * old key is removed out of band; silently re-trusting a changed
 * key is exactly the MITM this exists to stop.
 */
export type HostKeyTrustDecision =
  'trust-known' | 'trust-new' | 'prompt' | 'reject-unknown' | 'reject-mismatch' | 'reject-invalid';

const FINGERPRINT = /^SHA256:[A-Za-z0-9+/]{20,}={0,2}$/;

export function decideHostKeyTrust(input: {
  policy: SshHostKeyPolicy;
  knownFingerprint: string | null;
  presentedFingerprint: string;
  userConfirmed?: boolean;
}): { decision: HostKeyTrustDecision; reason: string } {
  if (!FINGERPRINT.test(input.presentedFingerprint)) {
    return { decision: 'reject-invalid', reason: 'Presented fingerprint is malformed' };
  }
  if (input.knownFingerprint) {
    return input.knownFingerprint === input.presentedFingerprint
      ? { decision: 'trust-known', reason: 'Fingerprint matches the stored host key' }
      : {
          decision: 'reject-mismatch',
          reason: 'Host key changed; remove the old key out of band before trusting a new one',
        };
  }
  if (input.policy === 'accept-new') {
    return { decision: 'trust-new', reason: 'Policy accepts first-seen host keys' };
  }
  if (input.policy === 'yes') {
    return { decision: 'reject-unknown', reason: 'Policy requires a pre-trusted host key' };
  }
  return input.userConfirmed
    ? { decision: 'trust-new', reason: 'User confirmed the first-seen fingerprint' }
    : { decision: 'prompt', reason: 'First-seen host key needs fingerprint confirmation' };
}
