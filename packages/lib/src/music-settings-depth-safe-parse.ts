import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (error) {
    ignoreCaughtError(
      'parse music settings depth json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}
