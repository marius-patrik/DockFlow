import { describe, expect, test } from 'bun:test';
import { formatBinding } from '@/lib/format-binding';
import { handleBinding } from '@/lib/handle-binding';
import { isChordPrefix } from '@/lib/is-chord-prefix';
import { registerCommand } from '@/lib/register-command';

describe('chord keybindings', () => {
  test('mod+k z runs zen, mod+k alone runs palette after timeout', async () => {
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'test.palette',
        label: 'Palette',
        category: 'Test',
        defaultBinding: 'mod+k',
        handler: () => ran.push('palette'),
      }),
      registerCommand({
        id: 'test.zen',
        label: 'Zen',
        category: 'Test',
        defaultBinding: 'mod+k z',
        handler: () => ran.push('zen'),
      }),
    ];
    try {
      expect(isChordPrefix('mod+k')).toBe(true);
      expect(handleBinding('mod+k')).toBe(true);
      expect(ran).toEqual([]);
      expect(handleBinding('z')).toBe(true);
      expect(ran).toEqual(['zen']);

      expect(handleBinding('mod+k')).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 600));
      expect(ran).toEqual(['zen', 'palette']);

      // Non-matching second key: prefix command runs, key processed.
      expect(handleBinding('mod+k')).toBe(true);
      expect(handleBinding('q')).toBe(false);
      expect(ran).toEqual(['zen', 'palette', 'palette']);
    } finally {
      for (const dispose of disposers) dispose();
    }
  });

  test('formatBinding renders chords as two strokes', () => {
    expect(formatBinding('mod+k z')).toContain(' ');
    expect(formatBinding('mod+k z').endsWith('Z')).toBe(true);
  });
});

describe('when-gated keybindings', () => {
  test('same binding dispatches by context, gated-off never consumes', () => {
    const ran: string[] = [];
    let editor = 'schematic';
    const disposers = [
      registerCommand({
        id: 'test.rotate-schematic',
        label: 'Rotate schematic',
        category: 'Test',
        defaultBinding: 'r',
        when: () => editor === 'schematic',
        handler: () => ran.push('schematic'),
      }),
      registerCommand({
        id: 'test.rotate-pcb',
        label: 'Rotate PCB',
        category: 'Test',
        defaultBinding: 'r',
        when: () => editor === 'pcb',
        handler: () => ran.push('pcb'),
      }),
    ];
    try {
      expect(handleBinding('r')).toBe(true);
      editor = 'pcb';
      expect(handleBinding('r')).toBe(true);
      editor = 'other';
      expect(handleBinding('r')).toBe(false);
      expect(ran).toEqual(['schematic', 'pcb']);
    } finally {
      for (const dispose of disposers) dispose();
    }
  });
});
