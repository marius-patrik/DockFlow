import { api } from './set-api';
import { toggleFloatPanelById } from './toggle-float-panel-by-id';

export function toggleFloatActivePanel(): boolean {
  const id = api?.activePanel?.id;
  return id ? toggleFloatPanelById(id) : false;
}
