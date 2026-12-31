export interface FootprintIssue {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
}

export interface Ipc7351Options {
  family: string; // e.g. QFN, SOIC, R, C, BGA
  pinCount: number;
  bodyWidth: number;
  bodyLength: number;
  height?: number | undefined;
  pitch?: number | undefined;
  exposedPad?: number | undefined;
  density?: 'L' | 'N' | 'M' | undefined;
}

export interface PinPadMapping {
  matched: string[];
  pinsWithoutPads: string[];
  padsWithoutPins: string[];
  ok: boolean;
}
export { checkFootprint } from './footprint-editor';
export { ipc7351Name } from './ipc7351-name';
export { pinPadMapping } from './pin-pad-mapping';
