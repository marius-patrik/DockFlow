export function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}
