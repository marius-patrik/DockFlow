import { clampEdgeAreaSize } from '@/lib/clamp-edge-area-size';
import { edgeMaxSize } from './edge-max-size';
import { edgeMinSize } from './edge-min-size';

export function clampEdgeSize(size: number): number {
  return clampEdgeAreaSize(size, edgeMinSize(), edgeMaxSize());
}
