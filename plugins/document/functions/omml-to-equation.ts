import { unescapeXml } from './equations-unescape-xml';
import { normalTextToEquation } from './normal-text-to-equation';

function stripOmmlRuns(xml: string): string {
  return unescapeXml(xml.replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1').replace(/<[^>]+>/g, ''));
}

export function ommlToEquation(xml: string): string {
  let out = xml.slice(0, 100_000);
  // Iteratively collapse innermost structures back to linear source.
  for (let pass = 0; pass < 20; pass += 1) {
    const before = out;
    out = out
      .replace(
        /<m:f>(?:<m:fPr>.*?<\/m:fPr>)?<m:num>(.*?)<\/m:num><m:den>(.*?)<\/m:den><\/m:f>/gs,
        (_m, a, b) => `\\frac{${stripOmmlRuns(a)}}{${stripOmmlRuns(b)}}`,
      )
      .replace(
        /<m:rad>(?:<m:radPr>.*?<\/m:radPr>)?<m:deg\/><m:e>(.*?)<\/m:e><\/m:rad>/gs,
        (_m, a) => `\\sqrt{${stripOmmlRuns(a)}}`,
      )
      .replace(
        /<m:sSup>(?:<m:sSupPr>.*?<\/m:sSupPr>)?<m:e>(.*?)<\/m:e><m:sup>(.*?)<\/m:sup><\/m:sSup>/gs,
        (_m, a, b) => `${stripOmmlRuns(a)}^{${stripOmmlRuns(b)}}`,
      )
      .replace(
        /<m:sSub>(?:<m:sSubPr>.*?<\/m:sSubPr>)?<m:e>(.*?)<\/m:e><m:sub>(.*?)<\/m:sub><\/m:sSub>/gs,
        (_m, a, b) => `${stripOmmlRuns(a)}_{${stripOmmlRuns(b)}}`,
      );
    if (out === before) break;
  }
  return normalTextToEquation(stripOmmlRuns(out)).replace(/\s+/g, ' ').trim();
}
