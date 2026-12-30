export type CadCloseChoice = 'save' | 'discard' | 'cancel';

export interface CadProjectedEntity {
  id: string;
  x: number;
  y: number;
}

export interface CadHoverEntity {
  id: string;
  kind: 'body' | 'face' | 'edge' | 'vertex' | 'sketch' | 'component' | 'joint';
  name?: string | undefined;
  featureId?: string | undefined;
  featureName?: string | undefined;
}

export type CadBrowserNodeKind =
  'root' | 'component' | 'body' | 'sketch' | 'origin' | 'joint' | 'feature';

export interface CadBrowserNode {
  id: string;
  kind: CadBrowserNodeKind;
  label: string;
  suppressed: boolean;
  children: CadBrowserNode[];
}

export type CadBrowserOp =
  | { op: 'rename'; id: string; name: string }
  | { op: 'reorder'; id: string; direction: 'earlier' | 'later' }
  | { op: 'suppress'; id: string; suppressed: boolean }
  | { op: 'isolate'; id: string };

export const RADIAL_DIRECTIONS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;
