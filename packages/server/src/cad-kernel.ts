export const MAX_RESPONSE_BYTES = 128 * 1024 * 1024;

export const REQUEST_TIMEOUT_MS = 60_000;

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export const pending = new Map<number, Pending>();
