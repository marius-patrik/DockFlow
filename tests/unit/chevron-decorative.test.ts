import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

describe('placeable chevrons are decorative by default', () => {
  const renderer = readFileSync('src/components/shell-elements/part-02.tsx', 'utf8');
  test('no implicit toggle-sidebar action', () => {
    expect(renderer).toContain("instance.props?.action ?? 'none'");
    expect(renderer).not.toContain("instance.props?.action ?? 'toggle-sidebar'");
  });
  test('decorative chevron is not a button', () => {
    expect(renderer).toContain('if (!onClick)');
    expect(renderer).toContain('aria-hidden="true"');
  });
  test('inspector defaults to decorative, action still adjustable', () => {
    const panel = readFileSync('src/components/ShellEditPanel.tsx', 'utf8');
    expect(panel).toContain("instance.props?.action ?? 'none'");
    expect(panel).toContain('<SelectItem value="none">Decorative</SelectItem>');
    expect(panel).toContain('<SelectItem value="toggle-sidebar">Toggle sidebar</SelectItem>');
  });
});
