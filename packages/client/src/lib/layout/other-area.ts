import { type EdgeArea, panelArea, sidebarArea } from './edge-areas';

export const otherArea = (area: EdgeArea): EdgeArea =>
  area.id === 'panel' ? sidebarArea : panelArea;
