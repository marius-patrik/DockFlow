import { useSyncExternalStore } from 'react';
import { type DockAreaState, dockAreaListeners } from './sync';
import { dockAreaState } from './sync-store';

function subscribeDockAreaState(listener: () => void): () => void {
  dockAreaListeners.add(listener);
  return () => {
    dockAreaListeners.delete(listener);
  };
}

function getDockAreaState(): DockAreaState {
  return dockAreaState;
}

export function useDockAreaState(): DockAreaState {
  return useSyncExternalStore(subscribeDockAreaState, getDockAreaState, getDockAreaState);
}
