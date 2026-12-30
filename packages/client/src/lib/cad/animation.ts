export interface CadAnimationSample {
  timeSec: number;
  /** Per-component translation/rotation offsets ('' = whole model). */
  transforms: Record<
    string,
    { translation: [number, number, number]; rotation: [number, number, number] }
  >;
  opacities: Record<string, number>;
  explodeFactor: number;
  camera: { azimuthDeg: number; elevationDeg: number; distanceScale: number } | null;
  jointValues: Record<string, [number, number, number]>;
  activeActionIds: string[];
}
