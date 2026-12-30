import type { BoardDesignSetup } from './board-setup';

export function removeStackupEntry(setup: BoardDesignSetup, index: number): BoardDesignSetup {
  const entry = setup.stackup.entries[index];
  if (!entry) throw new Error(`No stackup entry ${index}`);
  if (entry.kind === 'copper')
    throw new Error('Copper entries are removed by lowering the copper layer count');
  return {
    ...setup,
    stackup: { ...setup.stackup, entries: setup.stackup.entries.filter((_, i) => i !== index) },
  };
}
