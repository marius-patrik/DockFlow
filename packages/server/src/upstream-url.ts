export const METADATA_HOSTNAMES = new Set(['metadata.google.internal', 'metadata.goog']);

export interface UpstreamPolicy {
  /** Private LAN / tailnet destinations allowed (browser opt-in, PDF proxy). */
  allowPrivateNetwork?: boolean | undefined;
  /** Loopback allowed (browser opt-in only; never the PDF proxy). */
  allowLoopback?: boolean | undefined;
}
