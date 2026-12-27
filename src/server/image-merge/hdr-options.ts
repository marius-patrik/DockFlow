export interface HdrOptions {
  exposuresEv?: number[] | undefined;
  align?: boolean | undefined;
  deghost?: boolean | undefined;
  exposure?: number | undefined;
  gamma?: number | undefined;
  detail?: number | undefined; // edge glow / local contrast
  shadow?: number | undefined;
  highlight?: number | undefined;
  vibrance?: number | undefined;
  saturation?: number | undefined;
  radius?: number | undefined;
}
