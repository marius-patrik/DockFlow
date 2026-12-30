import { containerById } from './container-by-id';
import { extensionOf } from './extension-of';
import { byExtension, type ContainerClassification } from './video-containers';
import { probeEntry } from './video-containers-probe-entry';

export function classifyContainer(input: {
  name: string;
  probeFormat?: string | null | undefined;
}): ContainerClassification {
  const name = input.name.trim();
  const extension = extensionOf(name);
  if (/^magnet:/i.test(name)) {
    return {
      entry: containerById('torrent'),
      extension,
      matchedBy: 'scheme',
      sniffWins: false,
      note: containerById('torrent')?.note ?? '',
    };
  }
  const extensionEntry = extension ? (byExtension.get(extension) ?? null) : null;
  const sniffed = input.probeFormat ? probeEntry(input.probeFormat, extension) : null;
  if (sniffed) {
    const sniffWins = extensionEntry !== null && extensionEntry.id !== sniffed.id;
    return {
      entry: sniffed,
      extension,
      matchedBy: 'probe',
      sniffWins,
      note: sniffWins
        ? `ffprobe sniffing (${input.probeFormat}) wins over the .${extension} extension.`
        : sniffed.note,
    };
  }
  if (extensionEntry)
    return {
      entry: extensionEntry,
      extension,
      matchedBy: 'extension',
      sniffWins: false,
      note: extensionEntry.note,
    };
  return {
    entry: null,
    extension,
    matchedBy: 'unknown',
    sniffWins: false,
    note: 'Unknown container: ffprobe sniffing decides before anything is refused.',
  };
}
