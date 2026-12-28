export function litellmBaseUrl(): string {
  return (process.env.LITELLM_BASE_URL ?? 'http://127.0.0.1:4000/v1').replace(/\/+$/, '');
}
