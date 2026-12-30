import type { Board, BoardGroup, Pad } from './board';

export interface FootprintPropertiesPatch {
  reference?: string | undefined;
  value?: string | undefined;
  /** Field upserts; a null value deletes the field. */
  fields?: Record<string, string | null> | undefined;
  dnp?: boolean | undefined;
  excludeFromBom?: boolean | undefined;
  excludeFromPos?: boolean | undefined;
  excludeFromSim?: boolean | undefined;
  boardOnly?: boolean | undefined;
}

export interface FootprintTemplateInput {
  libId: string;
  pads: Pad[];
  courtyardWidth: number;
  courtyardHeight: number;
}

export interface SwapReport {
  uuid: string;
  reference: string;
  fromLibId: string;
  toLibId: string;
  padsKept: number;
  padsAdded: string[];
  padsRemoved: string[];
  netsDropped: number[];
  skippedLocked: boolean;
}

export interface LockResult {
  board: Board;
  footprints: number;
  tracks: number;
  vias: number;
  graphics: number;
  unknown: string[];
}

export interface GroupTransformResult {
  board: Board;
  moved: string[];
  skippedLocked: string[];
  created: string[];
  group?: BoardGroup | undefined;
}

export type Point = [number, number];

export interface RatsnestLine {
  netId: number;
  net: string;
  from: Point;
  to: Point;
  fromRef: string;
  toRef: string;
  netClass: string;
  colour: string | null;
  visible: boolean;
}

export interface RatsnestViewOptions {
  mode: 'all' | 'net' | 'footprint';
  netId?: number | undefined;
  footprintUuid?: string | undefined;
  /** Net-class lookup injected by caller (board-setup resolveNetClass). */
  netClassOf?:
    | ((net: string) => {
        name: string;
        colour?: string | undefined;
        visible?: boolean | undefined;
      })
    | undefined;
}

export interface CourtyardHalo {
  uuid: string;
  reference: string;
  layer: string;
  courtyard: { left: number; right: number; top: number; bottom: number };
  halo: { left: number; right: number; top: number; bottom: number };
}

export interface CourtyardHaloReport {
  clearance: number;
  halos: CourtyardHalo[];
  courtyardOverlaps: Array<[string, string]>;
  haloOverlaps: Array<[string, string]>;
}
