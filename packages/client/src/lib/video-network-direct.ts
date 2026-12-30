import type { StreamClassification, StreamKind } from './video-network';

export function direct(
  kind: StreamKind,
  scheme: string,
  label: string,
  liveHint: boolean,
): StreamClassification {
  return {
    kind,
    scheme,
    directPlayable: true,
    needsRelay: false,
    liveHint,
    label,
    reason: null,
  };
}
