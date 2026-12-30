import { floatingElements } from './floating-elements';
import { api } from './set-api';

export function floatingElementForPanel(id: string): HTMLElement | undefined {
  const floating = (api?.groups ?? []).filter((group) => group.api.location.type === 'floating');
  const index = floating.findIndex((group) => group.panels.some((entry) => entry.id === id));
  return floatingElements()[index];
}
