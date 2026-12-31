export const MAX_INPUT_BYTES = 64 * 1024 * 1024;

export const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

export const DWG_TIMEOUT_MS = 60_000;

export class DwgConvertError extends Error {
  readonly code: 'missing' | 'failed' | 'timeout' | 'too-large' | 'invalid';
  constructor(code: DwgConvertError['code'], message: string) {
    super(message);
    this.code = code;
  }
}
