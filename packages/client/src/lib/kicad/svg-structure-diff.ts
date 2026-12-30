/** Structural visual diff: SVG element inventory of two renders. */
export function svgStructureDiff(expectedSvg: string, actualSvg: string) {
  const inventory = (svg: string) => {
    const counts: Record<string, number> = {};
    for (const match of svg.matchAll(/<([a-zA-Z][\w-]*)\b/g)) {
      counts[match[1] ?? ''] = (counts[match[1] ?? ''] ?? 0) + 1;
    }
    return counts;
  };
  const expected = inventory(expectedSvg);
  const actual = inventory(actualSvg);
  const differences = [...new Set([...Object.keys(expected), ...Object.keys(actual)])]
    .filter((tag) => expected[tag] !== actual[tag])
    .map((tag) => ({ tag, expected: expected[tag] ?? 0, actual: actual[tag] ?? 0 }));
  return { identical: differences.length === 0, expected, actual, differences };
}
