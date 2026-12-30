import { describe, expect, test } from 'bun:test';
import { diagramExportBackground } from '@dockflow/plugin-diagram/functions/diagram/diagram-export-background';
import { svgWithBackground } from '@dockflow/plugin-diagram/functions/diagram/svg-with-background';

describe('diagram export options', () => {
  test('background choices resolve to paint colours', () => {
    expect(diagramExportBackground('theme', '#111113')).toBe('#111113');
    expect(diagramExportBackground('white', '#111113')).toBe('#ffffff');
    expect(diagramExportBackground('black', '#111113')).toBe('#000000');
    expect(diagramExportBackground('transparent', '#111113')).toBeNull();
  });

  test('svg background rect covers the viewBox', () => {
    const svg = '<svg viewBox="-10 -20 300 200"><g/></svg>';
    expect(svgWithBackground(svg, '#ffffff')).toBe(
      '<svg viewBox="-10 -20 300 200"><rect x="-10" y="-20" width="300" height="200" fill="#ffffff"/><g/></svg>',
    );
    expect(svgWithBackground(svg, null)).toBe(svg);
  });
});
