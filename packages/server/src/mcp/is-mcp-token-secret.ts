export function isMcpTokenSecret(value: string): boolean {
  return /^dfmcp_[A-Za-z0-9_-]{43}$/.test(value);
}
