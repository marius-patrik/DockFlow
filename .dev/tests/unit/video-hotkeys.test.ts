import { describe, expect, test } from 'bun:test';
import { cycleTrackIndex } from '@/lib/cycle-track-index';
import { effectiveHotkeyBinding } from '@/lib/effective-hotkey-binding';
import { handleBinding } from '@/lib/handle-binding';
import { hotkeyConflicts } from '@/lib/hotkey-conflicts';
import { setContextKey } from '@/lib/keybinding-when/set-context-key';
import { nextZoom } from '@/lib/next-zoom';
import { percentSeekTarget } from '@/lib/percent-seek-target';
import { registerCommand } from '@/lib/register-command';
import { searchHotkeys } from '@/lib/search-hotkeys';
import { VIDEO_HOTKEY_WHEN, VIDEO_HOTKEYS } from '@/lib/video-hotkeys';

const byAction = (action: string) => VIDEO_HOTKEYS.find((entry) => entry.action === action);

describe('video hotkey catalogue (§27)', () => {
  test('covers every VLC default line with unique command ids', () => {
    const ids = VIDEO_HOTKEYS.map((entry) => entry.commandId);
    expect(new Set(ids).size).toBe(ids.length);
    const videoHotkeysIds = VIDEO_HOTKEYS.map((entry) => entry.commandId);
    expect(new Set(videoHotkeysIds).size).toBe(videoHotkeysIds.length);
    expect([...videoHotkeysIds].sort()).toEqual([
      'video.abLoop',
      'video.aspectCycle',
      'video.audioCycle',
      'video.audioDelayDown',
      'video.audioDelayUp',
      'video.bookmarkHere',
      'video.cropCycle',
      'video.deinterlaceCycle',
      'video.exitFullscreen',
      'video.fitCycle',
      'video.frameStep',
      'video.fullscreen',
      'video.goToTime',
      'video.loop',
      'video.mute',
      'video.next',
      'video.playPause',
      'video.previous',
      'video.rateDown',
      'video.rateFineDown',
      'video.rateFineUp',
      'video.rateNormal',
      'video.rateStepDown',
      'video.rateStepUp',
      'video.rateUp',
      'video.recordToggle',
      'video.seekBack',
      'video.seekBackLong',
      'video.seekBackMedium',
      'video.seekForward',
      'video.seekForwardLong',
      'video.seekForwardMedium',
      'video.seekPercent0',
      'video.seekPercent1',
      'video.seekPercent2',
      'video.seekPercent3',
      'video.seekPercent4',
      'video.seekPercent5',
      'video.seekPercent6',
      'video.seekPercent7',
      'video.seekPercent8',
      'video.seekPercent9',
      'video.shuffle',
      'video.snapshot',
      'video.stop',
      'video.subtitleCycle',
      'video.subtitleDelayDown',
      'video.subtitleDelayUp',
      'video.timeDisplay',
      'video.volumeDown',
      'video.volumeUp',
      'video.zoomCycle',
    ]);
    expect(VIDEO_HOTKEYS.every((entry) => entry.action && entry.defaultBinding)).toBe(true);
    const expected: Record<string, string> = {
      'play-pause': 'space',
      stop: 's',
      fullscreen: 'f',
      'exit-fullscreen': 'escape',
      'seek-back': 'arrowleft',
      'seek-forward': 'arrowright',
      'seek-back-long': 'shift+arrowleft',
      'seek-forward-long': 'shift+arrowright',
      'seek-back-medium': 'mod+arrowleft',
      'seek-forward-medium': 'mod+arrowright',
      'volume-up': 'arrowup',
      'volume-down': 'arrowdown',
      mute: 'm',
      'rate-fine-up': 'mod+arrowup',
      'rate-fine-down': 'mod+arrowdown',
      'rate-up': 'shift+=',
      'rate-down': '-',
      'rate-normal': '=',
      'rate-step-down': '[',
      'rate-step-up': ']',
      next: 'n',
      previous: 'p',
      loop: 'l',
      shuffle: 'r',
      'aspect-cycle': 'a',
      'crop-cycle': 'c',
      'fit-cycle': 'o',
      'zoom-cycle': 'z',
      'subtitle-cycle': 'v',
      'audio-cycle': 'b',
      'subtitle-delay-down': 'g',
      'subtitle-delay-up': 'h',
      'audio-delay-down': 'j',
      'audio-delay-up': 'k',
      'deinterlace-cycle': 'd',
      'time-display': 't',
      'frame-step': 'e',
      'go-to-time': 'mod+t',
      'bookmark-here': 'mod+b',
      'ab-loop': 'mod+l',
      snapshot: 'shift+s',
      'record-toggle': 'shift+r',
    };
    for (const [action, binding] of Object.entries(expected)) {
      expect(byAction(action)?.defaultBinding).toBe(binding);
    }
    for (let digit = 0; digit <= 9; digit += 1) {
      expect(byAction(`seek-percent-${digit}`)?.defaultBinding).toBe(String(digit));
    }
    expect(VIDEO_HOTKEY_WHEN).toBe("activePanelId == 'video'");
    // No two defaults collide inside the catalogue.
    const bindings = VIDEO_HOTKEYS.map((entry) => entry.defaultBinding);
    expect(new Set(bindings).size).toBe(bindings.length);
  });

  test('search folds diacritics and matches binding/action', () => {
    expect(searchHotkeys('').length).toBe(VIDEO_HOTKEYS.length);
    expect(searchHotkeys('snapshot').map((entry) => entry.action)).toEqual(['snapshot']);
    expect(searchHotkeys('mod+t').map((entry) => entry.action)).toEqual(['go-to-time']);
    expect(searchHotkeys('zzzz')).toEqual([]);
  });

  test('percent seek, track cycle and zoom cycle', () => {
    expect(percentSeekTarget(0, 600)).toBe(0);
    expect(percentSeekTarget(5, 600)).toBe(300);
    expect(percentSeekTarget(9, 600)).toBe(540);
    expect(percentSeekTarget(5, 0)).toBeNull();
    expect(percentSeekTarget(10, 600)).toBeNull();
    expect(cycleTrackIndex(null, 3)).toBe(0);
    expect(cycleTrackIndex(0, 3)).toBe(1);
    expect(cycleTrackIndex(2, 3)).toBe(-1);
    expect(cycleTrackIndex(0, 0)).toBe(-1);
    expect(nextZoom(1)).toBe(2);
    expect(nextZoom(2)).toBe(4);
    expect(nextZoom(4)).toBe(0.5);
    expect(nextZoom(0.5)).toBe(1);
    expect(nextZoom(1.5)).toBe(1);
  });
});

describe('hotkey conflict report', () => {
  test('ungated shell collision is a conflict, other-panel scope is scoped', () => {
    const report = hotkeyConflicts({}, [
      { commandId: 'omnibar.focus', binding: 'mod+l' },
      { commandId: 'browser.new-tab', binding: 'mod+t', whenClause: "activePanelId == 'browser'" },
      { commandId: 'unrelated', binding: 'mod+alt+q' },
    ]);
    expect(report).toEqual([
      {
        binding: 'mod+l',
        videoCommandIds: ['video.abLoop'],
        shellCommandIds: ['omnibar.focus'],
        kind: 'conflict',
      },
      {
        binding: 'mod+t',
        videoCommandIds: ['video.goToTime'],
        shellCommandIds: ['browser.new-tab'],
        kind: 'scoped',
      },
    ]);
  });

  test('overrides resolve collisions and can create duplicates', () => {
    expect(
      hotkeyConflicts({ 'video.abLoop': 'mod+shift+l' }, [
        { commandId: 'omnibar.focus', binding: 'mod+l' },
      ]),
    ).toEqual([]);
    const duplicate = hotkeyConflicts({ 'video.stop': 'space' }, []);
    expect(duplicate).toEqual([
      {
        binding: 'space',
        videoCommandIds: ['video.playPause', 'video.stop'],
        shellCommandIds: [],
        kind: 'conflict',
      },
    ]);
    const entry = byAction('stop');
    if (!entry) throw new Error('stop missing');
    expect(effectiveHotkeyBinding(entry, {})).toBe('s');
    expect(effectiveHotkeyBinding(entry, { 'video.stop': '' })).toBe('');
  });
});

describe('scoped bindings win in the registry', () => {
  test('video-scoped command beats ungated shell command only while active', () => {
    const calls: string[] = [];
    const disposeShell = registerCommand({
      id: 'test.shell-focus',
      label: 'Shell focus',
      category: 'General',
      defaultBinding: 'mod+alt+l',
      handler: () => calls.push('shell'),
    });
    const disposeVideo = registerCommand({
      id: 'test.video-ab',
      label: 'Video A-B',
      category: 'Video',
      defaultBinding: 'mod+alt+l',
      whenClause: VIDEO_HOTKEY_WHEN,
      handler: () => calls.push('video'),
    });
    try {
      setContextKey('activePanelId', 'files');
      expect(handleBinding('mod+alt+l')).toBe(true);
      setContextKey('activePanelId', 'video');
      expect(handleBinding('mod+alt+l')).toBe(true);
      expect(calls).toEqual(['shell', 'video']);
    } finally {
      disposeShell();
      disposeVideo();
      setContextKey('activePanelId', '');
    }
  });
});
