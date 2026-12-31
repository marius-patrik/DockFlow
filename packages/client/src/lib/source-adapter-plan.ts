import { type LocationKind, SOURCE_CAPABILITIES, type SourceCapabilities } from './music-residency';

/**
 * Executable adapter steps per source kind, derived from the one capability
 * surface so panel, server and tests cannot disagree about what a source
 * can do. Kinds without byte access name their blocker instead of faking it.
 */
export function sourceAdapterPlan(kind: LocationKind): {
  kind: LocationKind;
  capabilities: SourceCapabilities;
  executable: boolean;
  steps: string[];
  blockers: string[];
} {
  const capabilities = SOURCE_CAPABILITIES.find((entry) => entry.kind === kind);
  if (!capabilities) throw new RangeError(`Unknown source kind ${kind}`);
  const steps: string[] = [];
  if (capabilities.scan) steps.push('scan-catalogue');
  if (capabilities.watch) steps.push('watch-changes');
  if (capabilities.openRange) steps.push('open-range');
  if (capabilities.writeTags) steps.push('write-tags');
  if (capabilities.deleteCopy) steps.push('delete-copy');
  if (capabilities.relay) steps.push('relay-with-consent-and-caps');
  const blockers: string[] = [];
  if (kind === 'youtube') blockers.push('Official embed player only; no byte access');
  if (kind === 'remote') blockers.push('Stream resolved at play time; licence shown per track');
  if (kind === 'relay') blockers.push('Owning device must be online and consent to relay');
  return { kind, capabilities, executable: steps.length > 0, steps, blockers };
}
