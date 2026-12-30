export interface GltfNode {
  name?: string | undefined;
  mesh?: number;
  camera?: number;
  translation?: number[];
  rotation?: number[] | undefined;
  scale?: number[] | undefined;
  children?: number[];
}
