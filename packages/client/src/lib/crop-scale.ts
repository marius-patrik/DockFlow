/**
 * Scale that makes a native-aspect frame fill a crop-aspect window:
 * cropping a 4:3 frame to 16:9 keeps full width and discards height,
 * so the frame scales by native/crop vertically relative to fit.
 */
export function cropScale(nativeAspect: number, targetAspect: number): number {
  if (!(nativeAspect > 0) || !(targetAspect > 0)) return 1;
  return Math.max(nativeAspect / targetAspect, targetAspect / nativeAspect);
}
