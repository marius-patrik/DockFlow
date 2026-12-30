import { describe, expect, test } from 'bun:test';
import { dockPreviewCaption } from '@dockflow/plugin-preferences/functions/dock-preview/dock-preview-caption';
import { resolveDockPreview } from '@dockflow/plugin-preferences/functions/dock-preview/resolve-dock-preview';

const junk = {
  placement: undefined,
  dockPosition: undefined,
  dockAlign: undefined,
  dockOffset: undefined,
  dockSize: undefined,
  dockMagnification: undefined,
  dockMagnificationScale: undefined,
  dockAutoHide: undefined,
  dockShowLabels: undefined,
  dockRunningIndicator: undefined,
  dockShowSettings: undefined,
  activityBarSide: undefined,
  activityBarAlign: undefined,
  activityBarStartButton: undefined,
  activityBarLabels: undefined,
};

describe('resolveDockPreview', () => {
  test('junk input resolves to the stock sidebar surface', () => {
    const model = resolveDockPreview(junk);
    expect(model.placement).toBe('sidebar');
    expect(model.orientation).toBe('vertical');
    expect(model.edge).toBe('left');
    expect(model.showLabels).toBe(true);
    expect(model.magnificationScale).toBe(1);
  });

  test('floating dock defaults mirror the live dock', () => {
    const model = resolveDockPreview({ ...junk, placement: 'dock-floating' });
    expect(model.edge).toBe('bottom');
    expect(model.align).toBe('center');
    expect(model.dockOffset).toBe(4);
    expect(model.dockSize).toBe(44);
    expect(model.buttonPx).toBe(26); // 44 * 0.6 rounded
    expect(model.iconPx).toBe(14);
    expect(model.offsetPx).toBe(2);
    expect(model.magnificationScale).toBe(1.55);
    expect(model.showIndicator).toBe(true);
    expect(model.showSettings).toBe(true);
    expect(model.showLabels).toBe(false);
    expect(model.autoHide).toBe(false);
  });

  test('dock values clamp like the live dock', () => {
    const model = resolveDockPreview({
      ...junk,
      placement: 'dock-floating',
      dockPosition: 'left',
      dockAlign: 'end',
      dockOffset: 999,
      dockSize: 4,
      dockMagnificationScale: 9,
    });
    expect(model.orientation).toBe('vertical');
    expect(model.edge).toBe('left');
    expect(model.align).toBe('end');
    expect(model.dockOffset).toBe(64);
    expect(model.dockSize).toBe(16);
    expect(model.buttonPx).toBe(14); // stage floor
    expect(model.magnificationScale).toBe(2.5);
  });

  test('magnification off collapses the scale to 1', () => {
    const model = resolveDockPreview({
      ...junk,
      placement: 'dock-floating',
      dockMagnification: false,
      dockMagnificationScale: 2,
    });
    expect(model.magnificationScale).toBe(1);
  });

  test('activity bar side, horizontal align/start/labels', () => {
    const side = resolveDockPreview({
      ...junk,
      placement: 'activity-bar',
      activityBarSide: 'right',
    });
    expect(side.edge).toBe('right');
    expect(side.orientation).toBe('vertical');
    expect(side.showSettings).toBe(true);

    const bottom = resolveDockPreview({
      ...junk,
      placement: 'activity-bar-bottom',
      activityBarAlign: 'center',
      activityBarStartButton: true,
      activityBarLabels: true,
    });
    expect(bottom.edge).toBe('bottom');
    expect(bottom.orientation).toBe('horizontal');
    expect(bottom.align).toBe('center');
    expect(bottom.showStartButton).toBe(true);
    expect(bottom.showLabels).toBe(true);
  });

  test('legacy dock-edge previews as the bottom activity bar', () => {
    const model = resolveDockPreview({ ...junk, placement: 'dock-edge' });
    expect(model.placement).toBe('activity-bar-bottom');
    expect(model.edge).toBe('bottom');
  });

  test('hidden has no surface geometry', () => {
    const model = resolveDockPreview({ ...junk, placement: 'hidden', dockAutoHide: true });
    expect(model.orientation).toBe('none');
    expect(model.edge).toBeNull();
    expect(model.buttonPx).toBe(0);
    expect(model.autoHide).toBe(false);
  });

  test('scale factor scales button and offset', () => {
    const model = resolveDockPreview({ ...junk, placement: 'dock-floating', scale: 1 });
    expect(model.buttonPx).toBe(44);
    expect(model.offsetPx).toBe(4);
  });
});

describe('dockPreviewCaption', () => {
  test('floating dock caption carries the effective configuration', () => {
    const model = resolveDockPreview({
      ...junk,
      placement: 'dock-floating',
      dockAutoHide: true,
    });
    expect(dockPreviewCaption(model)).toEqual([
      { key: 'placement', value: 'dock-floating' },
      { key: 'position', value: 'bottom' },
      { key: 'align', value: 'center' },
      { key: 'offset', value: '4px' },
      { key: 'size', value: '44px' },
      { key: 'magnification', value: '1.55×' },
      { key: 'autoHide', value: 'on' },
    ]);
  });

  test('hidden and sidebar captions are placement only', () => {
    expect(dockPreviewCaption(resolveDockPreview({ ...junk, placement: 'hidden' }))).toEqual([
      { key: 'placement', value: 'hidden' },
    ]);
    expect(dockPreviewCaption(resolveDockPreview(junk))).toEqual([
      { key: 'placement', value: 'sidebar' },
    ]);
  });

  test('magnification fact drops when magnification is off', () => {
    const model = resolveDockPreview({
      ...junk,
      placement: 'dock-floating',
      dockMagnification: false,
    });
    expect(dockPreviewCaption(model).some((fact) => fact.key === 'magnification')).toBe(false);
  });
});
