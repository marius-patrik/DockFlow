import { EDGE_MIN_SIZE } from './edge-areas';
import { edgeThemeSize } from './edge-areas-edge-theme-size';

export function edgeMinSize(): number {
  return edgeThemeSize('--secondary-panel-min-size', EDGE_MIN_SIZE, 48, 400);
}
