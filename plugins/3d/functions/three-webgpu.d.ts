declare module 'three/webgpu' {
  import type { WebGLRendererParameters } from 'three';

  /** Minimal surface of three 0.180 WebGPURenderer used by the Blender
   * viewport (@types/three has no three/webgpu entry yet). */
  export class WebGPURenderer {
    constructor(parameters?: WebGLRendererParameters & { forceWebGL?: boolean });
    domElement: HTMLCanvasElement;
    init(): Promise<void>;
    setSize(width: number, height: number, updateStyle?: boolean): void;
    setPixelRatio(value: number): void;
    setClearColor(color: number | string, alpha?: number): void;
    render(scene: unknown, camera: unknown): void;
    dispose(): void;
  }
}
