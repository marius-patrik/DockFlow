import type { RasterImage } from './raster-codecs';

export interface PsdLayerInput {
  name: string;
  image: RasterImage;
  opacity?: number;
  visible?: boolean;
}

export interface PsdLayer {
  name: string;
  image: RasterImage;
  opacity: number;
  visible: boolean;
}

export interface DecodedPsd {
  width: number;
  height: number;
  composite: RasterImage;
  layers: PsdLayer[];
}
