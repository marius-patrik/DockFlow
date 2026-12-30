export type Point = [number, number];

export type CornerMode = '45' | '90' | 'free';

export type RouterMode = 'highlight' | 'shove' | 'walk-around';

export type ViaType = 'through' | 'blind' | 'buried' | 'microvia';

export interface RoutingOptions {
  cornerMode: CornerMode;
  routerMode: RouterMode;
  snapToPads: boolean;
  optimize: boolean;
  removeRedundant: boolean;
  viaType: ViaType;
}

export interface RoutingCollision {
  kind: 'pad' | 'track' | 'via';
  reference: string;
  netId: number;
  clearanceMm: number;
  requiredMm: number;
}

export interface Obstacle {
  kind: RoutingCollision['kind'];
  reference: string;
  netId: number;
  layer: string;
  center: Point;
  radius: number;
  segment?: [Point, Point];
}

export const VIA_TYPE_CYCLE: ViaType[] = ['through', 'blind', 'buried', 'microvia'];

export interface ViaSize {
  diameter: number;
  drill: number;
}
