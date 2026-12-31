import { edgeThemeSize } from './edge-areas-edge-theme-size';

export function edgeMaxSize(): number {
  return edgeThemeSize('--secondary-panel-max-size', 0, 0, 1600);
}
