import { describe, expect, test } from 'bun:test';
import { extractSymbols } from '../../../packages/client/src/lib/extract-symbols';
import { findHighlightLine } from '../../../packages/client/src/lib/find-highlight-line';
import { parseGeoJson } from '../../../packages/client/src/lib/parse-geo-json';
import { parseGitHubUrl } from '../../../packages/client/src/lib/parse-git-hub-url';
import { parseStl } from '../../../packages/client/src/lib/parse-stl';
import { parseTopics } from '../../../packages/client/src/lib/parse-topics';

describe('parseGeoJson', () => {
  test('feature collection with polygon, line and point', () => {
    const preview = parseGeoJson(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Bratislava', population: 475000 },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [17, 48],
                  [18, 48],
                  [18, 49],
                  [17, 48],
                ],
              ],
            },
          },
          {
            type: 'Feature',
            properties: {},
            geometry: { type: 'Point', coordinates: [17.1, 48.14] },
          },
        ],
      }),
    );
    expect(preview?.featureCount).toBe(2);
    expect(preview?.geometryTypes).toEqual(['Polygon', 'Point']);
    expect(preview?.paths).toHaveLength(1);
    expect(preview?.points).toHaveLength(1);
    expect(preview?.bounds).toEqual({ minLon: 17, minLat: 48, maxLon: 18, maxLat: 49 });
    expect(preview?.sampleProperties).toEqual({ name: 'Bratislava', population: '475000' });
  });

  test('bare geometry and invalid input', () => {
    expect(parseGeoJson('{"type":"LineString","coordinates":[[0,0],[1,1]]}')?.paths).toHaveLength(
      1,
    );
    expect(parseGeoJson('not json')).toBeNull();
    expect(parseGeoJson('{"hello":1}')).toBeNull();
  });
});

function binaryStl(): Uint8Array {
  const bytes = new Uint8Array(84 + 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, 1, true);
  const vertices: Array<[number, number, number]> = [
    [0, 0, 0],
    [10, 0, 0],
    [0, 10, 0],
  ];
  vertices.forEach((vertex, index) => {
    vertex.forEach((value, axis) => {
      view.setFloat32(84 + 12 + index * 12 + axis * 4, value, true);
    });
  });
  return bytes;
}

describe('parseStl', () => {
  test('binary triangle', () => {
    const preview = parseStl(binaryStl());
    expect(preview?.format).toBe('binary');
    expect(preview?.triangleCount).toBe(1);
    expect(preview?.polygons).toHaveLength(1);
    expect(preview?.bounds.max).toEqual([10, 10, 0]);
  });

  test('ascii solid', () => {
    const preview = parseStl(
      new TextEncoder().encode(
        'solid cube\n facet normal 0 0 1\n  outer loop\n   vertex 0 0 0\n   vertex 1 0 0\n   vertex 0 1 1\n  endloop\n endfacet\nendsolid cube\n',
      ),
    );
    expect(preview?.format).toBe('ascii');
    expect(preview?.triangleCount).toBe(1);
    expect(parseStl(new TextEncoder().encode('hello'))).toBeNull();
  });
});

describe('extractSymbols', () => {
  test('typescript declarations with lines', () => {
    const symbols = extractSymbols(
      [
        'export interface Props { id: string }',
        'export type Mode = "a" | "b";',
        'export class Widget {}',
        'export function render() {}',
        'const helper = (value: number) => value * 2;',
        'const plain = 42;',
      ].join('\n'),
    );
    expect(symbols).toEqual([
      { name: 'Props', kind: 'interface', line: 1 },
      { name: 'Mode', kind: 'type', line: 2 },
      { name: 'Widget', kind: 'class', line: 3 },
      { name: 'render', kind: 'function', line: 4 },
      { name: 'helper', kind: 'function', line: 5 },
    ]);
  });

  test('python and rust', () => {
    expect(
      extractSymbols('def main():\n    pass\nclass App:\n    pass').map((s) => s.name),
    ).toEqual(['main', 'App']);
    expect(extractSymbols('pub fn run() {}\npub struct State {}').map((s) => s.name)).toEqual([
      'run',
      'State',
    ]);
  });
});

describe('findHighlightLine', () => {
  const text = 'const a = 1;\nfunction target() {\n  return needleValue;\n}\n';
  test('fragment line verbatim', () => {
    expect(findHighlightLine(text, '  return needleValue;')).toBe(3);
  });
  test('query terms fallback', () => {
    expect(findHighlightLine(text, 'function target')).toBe(2);
    expect(findHighlightLine(text, 'missing symbol')).toBeNull();
    expect(findHighlightLine(text, '  ')).toBeNull();
  });
});

describe('parseTopics', () => {
  test('normalises, dedupes, validates', () => {
    expect(parseTopics('React, typescript react  bad_topic! ok-name')).toEqual([
      'react',
      'typescript',
      'ok-name',
    ]);
  });
});

describe('blob line anchor routing', () => {
  test('#L42 parses to a file route with line', () => {
    expect(
      parseGitHubUrl('https://github.com/a/b/blob/main/packages/client/src/index.ts#L42'),
    ).toEqual({
      kind: 'file',
      repo: 'a/b',
      ref: 'main',
      path: 'packages/client/src/index.ts',
      line: 42,
    });
  });
});
