import type { OpenTarget } from './core';

/** Last active area for generic opens (see open-target doc in layout-edge-areas). */
export let lastOpenTarget: OpenTarget | null = null;

export function setLastOpenTarget(next: OpenTarget | null) {
  lastOpenTarget = next;
}
