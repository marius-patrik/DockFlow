import { unescapeXml } from './equations-unescape-xml';
import { normalTextToEquation } from './normal-text-to-equation';

function stripMathMl(xml: string): string {
  return unescapeXml(xml.replace(/<[^>]+>/g, ''));
}

export function mathMlToEquation(xml: string): string {
  let out = xml.slice(0, 100_000);
  for (let pass = 0; pass < 20; pass += 1) {
    const before = out;
    out = out
      .replace(
        /<mfrac><mrow>(.*?)<\/mrow><mrow>(.*?)<\/mrow><\/mfrac>/gs,
        (_m, a, b) => `\\frac{${stripMathMl(a)}}{${stripMathMl(b)}}`,
      )
      .replace(/<msqrt><mrow>(.*?)<\/mrow><\/msqrt>/gs, (_m, a) => `\\sqrt{${stripMathMl(a)}}`)
      .replace(
        /<msup><mrow>(.*?)<\/mrow><mrow>(.*?)<\/mrow><\/msup>/gs,
        (_m, a, b) => `${stripMathMl(a)}^{${stripMathMl(b)}}`,
      )
      .replace(
        /<msub><mrow>(.*?)<\/mrow><mrow>(.*?)<\/mrow><\/msub>/gs,
        (_m, a, b) => `${stripMathMl(a)}_{${stripMathMl(b)}}`,
      );
    if (out === before) break;
  }
  return normalTextToEquation(stripMathMl(out)).replace(/\s+/g, ' ').trim();
}
