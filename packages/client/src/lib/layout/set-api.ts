import type { DockviewApi } from 'dockview-react';
import { globalSlot } from './core';

export let api: DockviewApi | null = globalSlot.__dockflowApi ?? null;

export function setApi(next: DockviewApi | null) {
  api = next;
}
