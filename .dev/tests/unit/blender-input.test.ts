import { describe, expect, test } from 'bun:test';
import {
  colorReadout,
  displayChord,
  emulateMouse,
  emulateNumpad,
  evaluateNumericExpression,
  exportKeymap,
  hsvToHex,
  inputConflicts,
  inputReadout,
  normalizeChord,
  normalizeInput,
  parseKeymap,
  resetScrubValue,
  resolveChord,
  scrubValue,
  searchBindings,
} from '../../../packages/client/src/lib/blender/input';
import { applyInputOperator } from '../../../packages/client/src/lib/blender/input-operators';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';

describe('blender input', () => {
  test('normalize seeds the blender preset and repairs junk', () => {
    const document = defaultSceneDocument();
    const state = normalizeInput(document);
    expect(state.preset).toBe('blender');
    expect(state.bindings.length).toBe(87);
    expect(new Set(state.bindings.map((binding) => binding.operator)).size).toBe(87);
    expect([...new Set(state.bindings.map((binding) => binding.context))].sort()).toEqual([
      'animation',
      'curve',
      'global',
      'greasePencil',
      'mesh',
      'node',
      'object',
      'paint',
      'scripting',
      'sculpt',
      'sequencer',
      'shader',
      'tracking',
      'uv',
      'viewport',
    ]);
    expect(state.modalKeymaps.length).toBe(7);
    expect(state.palette.length).toBe(6);

    document.input = {
      preset: 'bogus',
      bindings: [
        { id: 'x', operator: 'mesh.extrude', chord: 'shift+e', context: 'nope' },
        { id: 'x', operator: 'mesh.fill', chord: 'F', context: 'mesh' },
        { operator: '', chord: 'G' },
        { operator: 'bad', chord: 'Ctrl+' },
      ],
      preferences: { dragThresholdPx: 999, selectMouse: 'middle', spacebarAction: 'zoom' },
      palette: ['#ABCDEF', 'red', '#abcdef'],
      eyedropperSample: 'junk',
    } as never;
    const repaired = normalizeInput(document);
    expect(repaired.preset).toBe('blender');
    expect(repaired.bindings.length).toBe(2);
    expect(repaired.bindings[0]?.chord).toBe('Shift+E');
    expect(repaired.bindings[0]?.context).toBe('global');
    expect(repaired.bindings[1]?.id).not.toBe('x');
    expect(repaired.preferences.dragThresholdPx).toBe(50);
    expect(repaired.preferences.selectMouse).toBe('left');
    expect(repaired.preferences.spacebarAction).toBe('play');
    expect(repaired.palette).toEqual(['#abcdef']);
    expect(repaired.eyedropperSample).toBe('#61afef');
  });

  test('chord algebra: normalise, numpad, mouse emulation, display', () => {
    expect(normalizeChord('shift+ctrl+z')).toBe('Ctrl+Shift+Z');
    expect(normalizeChord('cmd+shift+p')).toBe('Shift+Cmd+P');
    expect(normalizeChord('escape')).toBe('Esc');
    expect(normalizeChord('numpad1')).toBe('Numpad1');
    expect(normalizeChord('Ctrl+')).toBe('');
    expect(normalizeChord('Ctrl+Shift')).toBe('');
    expect(emulateNumpad('1', true)).toBe('Numpad1');
    expect(emulateNumpad('Ctrl+.', true)).toBe('Ctrl+Numpad.');
    expect(emulateNumpad('1', false)).toBe('1');
    expect(emulateMouse('Alt+LMB', true)).toBe('MMB');
    expect(emulateMouse('Shift+Alt+LMB', true)).toBe('Shift+MMB');
    expect(emulateMouse('Alt+LMB', false)).toBe('Alt+LMB');
    expect(displayChord('Shift+Cmd+P', 'mac')).toBe('⇧⌘P');
    expect(displayChord('Cmd+S', 'windows')).toBe('Ctrl+S');
  });

  test('resolution: context beats global, focus scoping, spacebar preference', () => {
    const document = defaultSceneDocument();
    const state = normalizeInput(document);
    // F is mesh.fill in mesh context, sculpt.brushSize in sculpt.
    expect(resolveChord(state, 'F', 'mesh', true)?.operator).toBe('mesh.fill');
    expect(resolveChord(state, 'F', 'sculpt', true)?.operator).toBe('sculpt.brushSize');
    expect(resolveChord(state, 'G', 'mesh', true)?.operator).toBe('transform.translate');
    expect(resolveChord(state, 'G', 'mesh', false)).toBeNull();
    expect(resolveChord(state, 'Space', 'viewport', true)?.operator).toBe('anim.play');
    applyInputOperator(document, {
      operator: 'updatePreference',
      key: 'spacebarAction',
      value: 'search',
    });
    expect(resolveChord(normalizeInput(document), 'Space', 'viewport', true)?.operator).toBe(
      'wm.searchMenu',
    );
    // Numpad emulation makes plain 1 resolve the front view.
    applyInputOperator(document, {
      operator: 'updatePreference',
      key: 'numpadEmulation',
      value: true,
    });
    expect(resolveChord(normalizeInput(document), '1', 'viewport', true)?.operator).toBe(
      'view3d.viewFront',
    );
    // Disabled bindings never win.
    const grab = state.bindings.find((binding) => binding.operator === 'transform.translate');
    applyInputOperator(document, { operator: 'toggleBinding', bindingId: grab?.id });
    expect(resolveChord(normalizeInput(document), 'G', 'global', true)).toBeNull();
  });

  test('presets, rebind/add/remove, restore, export/import round-trip', () => {
    const document = defaultSceneDocument();
    applyInputOperator(document, { operator: 'setPreset', preset: 'industryCompatible' });
    let state = normalizeInput(document);
    expect(state.preset).toBe('industryCompatible');
    expect(
      state.bindings.find((binding) => binding.operator === 'transform.translate')?.chord,
    ).toBe('W');
    expect(() => applyInputOperator(document, { operator: 'setPreset', preset: 'emacs' })).toThrow(
      'Unknown keymap preset',
    );

    const extrude = state.bindings.find((binding) => binding.operator === 'mesh.extrude');
    applyInputOperator(document, {
      operator: 'rebindBinding',
      bindingId: extrude?.id,
      chord: 'alt+e',
    });
    expect(
      normalizeInput(document).bindings.find((binding) => binding.id === extrude?.id)?.chord,
    ).toBe('Alt+E');
    expect(() =>
      applyInputOperator(document, {
        operator: 'rebindBinding',
        bindingId: extrude?.id,
        chord: '++',
      }),
    ).toThrow('Invalid chord');

    applyInputOperator(document, {
      operator: 'addBinding',
      operatorId: 'custom.thing',
      label: 'Custom thing',
      context: 'mesh',
      chord: 'Ctrl+Shift+T',
    });
    state = normalizeInput(document);
    expect(searchBindings(state, 'custom').length).toBe(1);
    expect(searchBindings(state, 'ctrl+shift+t').length).toBe(1);
    const custom = state.bindings.find((binding) => binding.operator === 'custom.thing');
    applyInputOperator(document, { operator: 'removeBinding', bindingId: custom?.id });
    expect(searchBindings(normalizeInput(document), 'custom').length).toBe(0);

    const exported = applyInputOperator(document, { operator: 'exportKeymap' }).output[0] ?? '';
    expect(parseKeymap(exported).preset).toBe('industryCompatible');
    const other = defaultSceneDocument();
    applyInputOperator(other, { operator: 'importKeymap', source: exported });
    expect(normalizeInput(other).preset).toBe('industryCompatible');
    expect(exportKeymap(normalizeInput(other))).toContain('dockflow-blender-keymap');
    expect(() => applyInputOperator(other, { operator: 'importKeymap', source: '{}' })).toThrow(
      'dockflow-blender-keymap',
    );

    applyInputOperator(document, { operator: 'restoreDefaults' });
    expect(
      normalizeInput(document).bindings.find((binding) => binding.operator === 'mesh.extrude')
        ?.chord,
    ).toBe('Ctrl+E');
  });

  test('conflicts: duplicates and shell collisions', () => {
    const document = defaultSceneDocument();
    const state = normalizeInput(document);
    // Ctrl+S (wm.save) shadows Dockflow save Cmd+S; Ctrl+P parent
    // shadows quick open. Both are reported, not hidden.
    const shell = inputConflicts(state).filter((conflict) => conflict.kind === 'shell');
    expect(shell.some((conflict) => conflict.detail.includes('Dockflow save'))).toBe(true);
    applyInputOperator(document, {
      operator: 'addBinding',
      operatorId: 'custom.grab',
      context: 'global',
      chord: 'G',
    });
    const duplicates = inputConflicts(normalizeInput(document)).filter(
      (conflict) => conflict.kind === 'duplicate',
    );
    expect(duplicates.some((conflict) => conflict.chord === 'G')).toBe(true);
  });

  test('modal keymaps editable', () => {
    const document = defaultSceneDocument();
    applyInputOperator(document, {
      operator: 'setModalChord',
      operatorId: 'mesh.knife',
      key: 'confirm',
      chord: 'Enter',
    });
    applyInputOperator(document, {
      operator: 'setModalChord',
      operatorId: 'mesh.knife',
      key: 'numericEntry',
      value: false,
    });
    const modal = normalizeInput(document).modalKeymaps.find(
      (entry) => entry.operator === 'mesh.knife',
    );
    expect(modal?.confirm).toBe('Enter');
    expect(modal?.numericEntry).toBe(false);
    expect(modal?.axisX).toBe('X');
  });

  test('numeric expressions: units, functions, driver prefix, safety', () => {
    expect(evaluateNumericExpression('1 + 2 * 3').value).toBe(7);
    expect(evaluateNumericExpression('(1 + 2) ^ 2').value).toBe(9);
    expect(evaluateNumericExpression('2cm').value).toBeCloseTo(0.02);
    expect(evaluateNumericExpression('2 cm').value).toBeCloseTo(0.02);
    expect(evaluateNumericExpression('1in + 1ft').value).toBeCloseTo(0.0254 + 0.3048);
    expect(evaluateNumericExpression('90deg').value).toBeCloseTo(Math.PI / 2);
    expect(evaluateNumericExpression('sqrt(9) + max(1, 5)').value).toBe(8);
    expect(evaluateNumericExpression('pi').value).toBeCloseTo(Math.PI);
    const driver = evaluateNumericExpression('#48 / 24');
    expect(driver.isDriver).toBe(true);
    expect(driver.value).toBe(2);
    expect(() => evaluateNumericExpression('frame / 24')).toThrow('Unknown name');
    expect(() => evaluateNumericExpression('1 / 0')).toThrow('Division by zero');
    expect(() => evaluateNumericExpression('process.exit()')).toThrow();
    expect(() => evaluateNumericExpression('')).toThrow('Empty');
  });

  test('drag scrub: shift precision, ctrl step, reset', () => {
    expect(scrubValue(1, 100)).toBe(2);
    expect(scrubValue(1, 100, { shift: true })).toBeCloseTo(1.1);
    expect(scrubValue(1, 37, { ctrl: true, step: 0.5 })).toBe(1.5);
    expect(resetScrubValue(0.25)).toBe(0.25);
  });

  test('colour fields: HSV/HSL/hex, gamma, palette, eyedropper', () => {
    const red = colorReadout('#ff0000', true);
    expect(red.hsv).toEqual([0, 1, 1]);
    expect(red.hsl).toEqual([0, 1, 0.5]);
    expect(red.linear[0]).toBe(1);
    const grey = colorReadout('#808080', true);
    expect(grey.linear[0]).toBeLessThan(grey.rgb[0]);
    expect(colorReadout('#808080', false).linear).toEqual(grey.rgb);
    expect(hsvToHex(120, 1, 1)).toBe('#00ff00');
    expect(hsvToHex(0, 0, 0.5)).toBe('#808080');

    const document = defaultSceneDocument();
    applyInputOperator(document, { operator: 'addPaletteColor', color: '#123456' });
    applyInputOperator(document, { operator: 'eyedropperSample', color: '#123456' });
    const readout = inputReadout(document, { chord: 'G', expression: '2cm' });
    expect(readout.palette).toContain('#123456');
    expect(readout.color.hex).toBe('#123456');
    expect(readout.resolved?.operator).toBe('transform.translate');
    expect(readout.resolvedUnfocused).toBeNull();
    expect(readout.numeric).toMatchObject({ unit: 'cm' });
    const paletteBefore = normalizeInput(document).palette.filter((c) => c !== '#123456');
    applyInputOperator(document, { operator: 'removePaletteColor', color: '#123456' });
    expect(normalizeInput(document).palette).toEqual(paletteBefore);
  });
});
