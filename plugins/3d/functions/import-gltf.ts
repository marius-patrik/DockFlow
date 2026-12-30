export interface GltfNode {
  name?: string | undefined;
  mesh?: number;
  camera?: number;
  translation?: number[];
  rotation?: number[] | undefined;
  scale?: number[] | undefined;
  children?: number[];
}
export { importGltfObjects } from './import-gltf-objects';
export { parseGltfJson } from './parse-gltf-json';
