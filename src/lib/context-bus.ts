import { useEffect, useId, useRef } from 'react';
import { create } from 'zustand';
import { type ContextItem, capContextItems, isSensitiveContextItem } from '@/lib/context-bus-core';
import type { ContextTarget } from '@/lib/context-target';
import { openPanel } from '@/lib/layout';

export type { ContextItem } from '@/lib/context-bus-core';
export { makeContextItem, renderContextItems } from '@/lib/context-bus-core';

/**
 * Context bus client registry (docs/plans/context-bus.md §2–3): panels
 * register producers for context-target types; "Send to" captures items
 * and opens the Agent composer with chips attached. Destination defaults
 * to the last used and persists per browser.
 */

export interface ContextProducer {
  targetTypes: string[];
  capture(target: ContextTarget): Promise<ContextItem[] | null>;
}

export type ContextDestination =
  { kind: 'agent' } | { kind: 'assistant' } | { kind: 'acp'; agentId?: string };

const producers = new Map<string, ContextProducer>();

export function useContextProducer(producer: ContextProducer): void {
  const instanceKey = useId();
  const latest = useRef(producer);
  latest.current = producer;
  const typesKey = producer.targetTypes.join(',');
  useEffect(() => {
    producers.set(instanceKey, {
      targetTypes: typesKey.split(','),
      capture: (target) => latest.current.capture(target),
    });
    return () => {
      producers.delete(instanceKey);
    };
  }, [instanceKey, typesKey]);
}

export function hasContextProducer(targetType: string): boolean {
  for (const producer of producers.values()) {
    if (producer.targetTypes.includes(targetType)) return true;
  }
  return false;
}

export async function captureContext(target: ContextTarget): Promise<ContextItem[]> {
  for (const producer of producers.values()) {
    if (!producer.targetTypes.includes(target.type)) continue;
    const items = await producer.capture(target);
    if (items && items.length > 0) {
      return capContextItems(items.filter((item) => !isSensitiveContextItem(item)));
    }
  }
  return [];
}

const DESTINATION_KEY = 'dockflow-context-destination';

function loadDestination(): ContextDestination {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(DESTINATION_KEY) ?? 'null',
    ) as ContextDestination | null;
    // Legacy stored destinations used kind 'percy' before the assistant
    // generalisation; migrate them instead of dropping the preference.
    if (parsed && (parsed.kind as string) === 'percy') return { kind: 'assistant' };
    if (parsed && (parsed.kind as string) === 'chat') return { kind: 'agent' };
    if (parsed && ['agent', 'assistant', 'acp'].includes(parsed.kind)) return parsed;
  } catch {
    // fall through
  }
  return { kind: 'agent' };
}

interface ContextBusState {
  chips: ContextItem[];
  destination: ContextDestination;
  /** Instruction prefilled into the composer by a send action. */
  pendingMessage: string | null;
  setPendingMessage(message: string | null): void;
  addChips(items: ContextItem[]): void;
  removeChip(id: string): void;
  clearChips(): void;
  setDestination(destination: ContextDestination): void;
}

export const useContextBus = create<ContextBusState>((set) => ({
  chips: [],
  destination: loadDestination(),
  pendingMessage: null,
  setPendingMessage: (message) => set({ pendingMessage: message }),
  addChips: (items) =>
    set((state) => ({
      chips: capContextItems([
        ...state.chips.filter((chip) => !items.some((item) => item.id === chip.id)),
        ...items,
      ]),
    })),
  removeChip: (id) => set((state) => ({ chips: state.chips.filter((chip) => chip.id !== id) })),
  clearChips: () => set({ chips: [] }),
  setDestination: (destination) => {
    localStorage.setItem(DESTINATION_KEY, JSON.stringify(destination));
    set({ destination });
  },
}));

/** Capture a target and open the Agent composer with its chips attached. */
export async function sendTargetToComposer(
  target: ContextTarget,
  destination?: ContextDestination,
): Promise<number> {
  const items = await captureContext(target);
  if (items.length === 0) return 0;
  const bus = useContextBus.getState();
  if (destination) bus.setDestination(destination);
  bus.addChips(items);
  openPanel('agent');
  window.dispatchEvent(
    new CustomEvent('dockflow:context-composer', {
      detail: { destination: destination ?? bus.destination },
    }),
  );
  return items.length;
}

/** Attach ready-made items (+ optional instruction) and open Agent. */
export function sendItemsToComposer(
  items: ContextItem[],
  options?: { destination?: ContextDestination; message?: string },
): void {
  const bus = useContextBus.getState();
  if (options?.destination) bus.setDestination(options.destination);
  if (options?.message) bus.setPendingMessage(options.message);
  bus.addChips(items);
  openPanel('agent');
  window.dispatchEvent(
    new CustomEvent('dockflow:context-composer', {
      detail: { destination: options?.destination ?? bus.destination },
    }),
  );
}
