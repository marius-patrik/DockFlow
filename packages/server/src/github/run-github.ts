import { TRPCError } from '@trpc/server';

export async function runGithub<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    const status = (error as { status?: number })?.status;
    const headers = (error as { response?: { headers?: Record<string, string> } })?.response
      ?.headers;
    const message = error instanceof Error ? error.message : 'GitHub API request failed';
    const rateLimited = status === 403 && headers?.['x-ratelimit-remaining'] === '0';
    const reset = headers?.['x-ratelimit-reset'];
    throw new TRPCError({
      code:
        status === 401
          ? 'UNAUTHORIZED'
          : status === 404
            ? 'NOT_FOUND'
            : status === 422
              ? 'BAD_REQUEST'
              : 'BAD_GATEWAY',
      message:
        status === 401
          ? 'GitHub authorization expired or was revoked. Reconnect GitHub to continue.'
          : rateLimited
            ? `GitHub rate limit reached${reset ? `, resets ${new Date(Number(reset) * 1000).toLocaleTimeString()}` : ''}.`
            : status
              ? `GitHub API ${status}: ${message}`
              : message,
    });
  }
}
