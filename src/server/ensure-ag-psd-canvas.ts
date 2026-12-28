/**
 * ag-psd needs a canvas factory even with useImageData: its composite
 * reader allocates ImageData through createCanvas unless
 * initializeCanvas supplies one. Server has no DOM canvas; layers are
 * handled as raw RGBA via sharp, so a minimal ImageData stub suffices.
 */
import { initializeCanvas } from 'ag-psd';

let initialised = false;

export function ensureAgPsdCanvas(): void {
  if (initialised) return;
  initialised = true;
  const createImageData = (width: number, height: number) =>
    ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
      colorSpace: 'srgb',
    }) as ImageData;
  initializeCanvas(
    (width, height) =>
      ({
        width,
        height,
        getContext: () => ({
          createImageData,
          putImageData: () => {},
          drawImage: () => {},
          getImageData: (_x: number, _y: number, w: number, h: number) => createImageData(w, h),
        }),
      }) as unknown as HTMLCanvasElement,
    createImageData,
  );
}
