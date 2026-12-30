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
  /**
   * Toning curve points (x/y on the 0..255 display scale, y may
   * overshoot to -255..510) applied to the tonemapped preview by
   * luminance ratio, extrapolating the end segments past white and
   * below black like the HDR Toning curve method. Absent = linear.
   */
  curvePoints?: { x: number; y: number }[] | undefined;
  /**
   * Complete toning in Camera Raw: the merged layer lands as a
   * non-destructive Camera Raw develop layer whose source is the
   * float radiance master, seeded with the merge toning settings,
   * instead of a baked tonemapped preview.
   */
  completeInAcr?: boolean | undefined;
}
