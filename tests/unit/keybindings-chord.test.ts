import { describe, expect, test } from 'bun:test';
import { formatBinding, handleBinding, isChordPrefix, registerCommand } from '@/lib/keybindings';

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
