export interface HdrOptions {
  exposuresEv?: number[] | undefined;
  align?: boolean | undefined;
  /** Largest bracket shift alignment searches, px (default 24). */
  alignMaxShift?: number | undefined;
  deghost?: boolean | undefined;
  /** Ghost suppression strength 0..100 (default 100 = reference only). */
  deghostAmount?: number | undefined;
  /** Feather radius of the ghost mask, px (default 4). */
  deghostRadius?: number | undefined;
  /** Index into the layer list kept where ghosts are removed; absent =
   * the frame whose exposure sits closest to 0 EV. */
  deghostReferenceIndex?: number | undefined;
  exposure?: number | undefined;
  gamma?: number | undefined;
  detail?: number | undefined; // edge glow / local contrast
  shadow?: number | undefined;
  highlight?: number | undefined;
  vibrance?: number | undefined;
  saturation?: number | undefined;
  radius?: number | undefined;
}
