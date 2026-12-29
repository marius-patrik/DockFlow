import { describe, expect, test } from 'bun:test';
import { terminalBellAnnouncement } from '../../../packages/client/src/lib/accessibility/terminal-bell-announcement';
import { SETTING_DEFAULTS } from '../../../packages/client/src/lib/settings-defaults';

describe('terminal bell live region (UX §8, TODO row 43)', () => {
  test('announces the bell when the user opted in', () => {
    expect(terminalBellAnnouncement(true, 1, 'Terminal bell')).toBe('Terminal bell');
  });

  test('repeat rings change the text so assistive tech re-announces', () => {
    expect(terminalBellAnnouncement(true, 2, 'Terminal bell')).toBe('Terminal bell (2)');
    expect(terminalBellAnnouncement(true, 3, 'Terminal bell')).toBe('Terminal bell (3)');
  });

  test('opt-in setting defaults off and silence is the default outcome', () => {
    expect(SETTING_DEFAULTS['terminal.bellAnnounce']).toBe(false);
    expect(terminalBellAnnouncement(false, 1, 'Terminal bell')).toBe('');
    expect(terminalBellAnnouncement(true, 0, 'Terminal bell')).toBe('');
  });
});
