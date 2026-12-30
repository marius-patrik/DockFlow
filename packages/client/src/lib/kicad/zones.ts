import type { ClipperLike, Ring } from '../illustrator/pathfinder';
import type { Zone, ZoneKeepout } from './board';

export type Point = [number, number];

export interface ZoneClipper extends ClipperLike {
  JoinType: { Round: unknown };
  EndType: { Polygon: unknown };
  InflatePathsD(
    paths: unknown,
    delta: number,
    join: unknown,
    end: unknown,
    miter: number,
    precision: number,
  ): {
    size(): number;
    get(i: number): { size(): number; get(j: number): { x: number; y: number } };
  };
}

export type NormalizedZoneSettings = {
  [K in
    | 'priority'
    | 'clearance'
    | 'hatch'
    | 'hatchPitch'
    | 'padConnection'
    | 'minThickness'
    | 'filledAreasThickness'
    | 'fillEnabled'
    | 'fillMode'
    | 'hatchThickness'
    | 'hatchGap'
    | 'hatchOrientation'
    | 'thermalGap'
    | 'thermalBridgeWidth'
    | 'thermalSpokes'
    | 'thermalSpokeAngle'
    | 'smoothing'
    | 'smoothingRadius'
    | 'islandRemoval'
    | 'islandAreaMin']-?: NonNullable<Zone[K]>;
} & { keepout: ZoneKeepout };

export interface ZoneFillReport {
  uuid: string;
  name: string;
  net: string;
  layer: string;
  outlineAreaMm2: number;
  filledAreaMm2: number;
  ringCount: number;
  islandsRemoved: number;
  thermalPads: number;
  spokes: number;
  hatchSegments: number;
}

export interface FillResult {
  rings: Ring[];
  report: ZoneFillReport;
}

export interface ZoneManagerEntry {
  uuid: string;
  name: string;
  net: string;
  netId: number;
  layers: string[];
  priority: number;
  fillMode: string;
  padConnection: string;
  keepout: ZoneKeepout;
  outlineAreaMm2: number;
  filledAreaMm2: number;
  filled: boolean;
}

export interface KeepoutViolation {
  zoneUuid: string;
  zoneName: string;
  kind: 'track' | 'via' | 'pad' | 'footprint';
  message: string;
  x: number;
  y: number;
}

export interface ZoneDrcMarker {
  rule: 'zone-unfilled' | 'zone-island' | 'zone-starved-thermal' | 'keepout';
  message: string;
  zoneUuid: string;
}

export interface ZoneRefillPolicy {
  refillOnSave: boolean;
  refillOnExport: boolean;
}
