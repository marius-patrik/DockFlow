import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

describe('placeable chevrons are decorative by default', () => {
  const renderer = readFileSync(
    'packages/client/src/components/shell-elements/part-02.tsx',
    'utf8',
  );
  test('no implicit toggle-sidebar action', () => {
    expect(renderer).toContain('resolveChevronAction(instance.props?.action)');
    expect(renderer).not.toContain("instance.props?.action ?? 'toggle-sidebar'");
    const resolver = readFileSync(
      'packages/client/src/lib/shell-sidebar/resolve-chevron-action.ts',
      'utf8',
    );
    // Unknown/missing actions resolve to decorative, never a toggle.
    expect(resolver).toContain(": 'none';");
    expect(resolver).not.toContain("? 'toggle-sidebar'");
  });
  test('decorative chevron is not a button', () => {
    expect(renderer).toContain("if (action === 'none')");
    expect(renderer).toContain('aria-hidden="true"');
    expect(renderer).toContain('pointer-events-none');
  });
  test('inspector defaults to decorative, action still adjustable', () => {
    const panel = readFileSync('packages/client/src/components/ShellEditPanel.tsx', 'utf8');
    expect(panel).toContain("instance.props?.action ?? 'none'");
    expect(panel).toContain('<SelectItem value="none">Decorative</SelectItem>');
    expect(panel).toContain('<SelectItem value="toggle-sidebar">Toggle sidebar</SelectItem>');
  });
});
