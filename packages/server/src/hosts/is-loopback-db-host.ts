export function isLoopbackDbHost(host: string | null | undefined): boolean {
  const value = (host ?? '').trim().toLowerCase();
  return (
    value === '' ||
    value === 'localhost' ||
    value === '127.0.0.1' ||
    value === '::1' ||
    value === '[::1]'
  );
}
