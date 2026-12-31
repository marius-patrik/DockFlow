import { useContextBus } from '@dockflow/lib/context-bus';

/** Destination picker: Agent / Assistant / Agent (last used persists). */
export function ContextDestinationPicker() {
  const destination = useContextBus((state) => state.destination);
  const setDestination = useContextBus((state) => state.setDestination);
  const chips = useContextBus((state) => state.chips);
  if (chips.length === 0) return null;
  return (
    <select
      aria-label="Context destination"
      className="h-7 rounded-md border border-border bg-background px-1.5 text-xs"
      value={destination.kind}
      onChange={(event) =>
        setDestination({ kind: event.target.value as 'agent' | 'assistant' | 'acp' })
      }
    >
      <option value="assistant">Send to Assistant</option>
      <option value="agent">Send to Agent</option>
      <option value="acp">Send to Agent</option>
    </select>
  );
}
