import { CLIENT_STATE_REF_PROVIDER, type ClientStateRef } from './music-residency';

export function withClientStateRef(
  externalRefs: unknown,
  state: ClientStateRef,
): Array<Record<string, unknown>> {
  const kept = (Array.isArray(externalRefs) ? externalRefs : []).filter(
    (ref) =>
      !ref ||
      typeof ref !== 'object' ||
      (ref as Record<string, unknown>).provider !== CLIENT_STATE_REF_PROVIDER,
  ) as Array<Record<string, unknown>>;
  kept.push({ provider: CLIENT_STATE_REF_PROVIDER, ...state });
  return kept;
}
