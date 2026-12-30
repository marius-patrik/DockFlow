export const SSH_KEY_TYPES = [
  'ssh-ed25519',
  'ssh-rsa',
  'ecdsa-sha2-nistp256',
  'ecdsa-sha2-nistp384',
  'ecdsa-sha2-nistp521',
  'sk-ssh-ed25519@openssh.com',
  'sk-ecdsa-sha2-nistp256@openssh.com',
] as const;

export interface ParsedSshKey {
  type: string;
  /** Base64 blob, as pasted. */
  blob: string;
  comment: string;
  /** Approximate key size in bits from the decoded blob length. */
  bits: number | null;
}
