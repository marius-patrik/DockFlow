import { equationLinear } from './equation-linear';
import { escapeXml } from './equations-escape-xml';
import { readBraceGroup } from './equations-read-brace-group';
import { equationPreview } from './symbols';

/** Linear source -> OMML body (recursive over frac/sqrt/scripts). */
function ommlBody(source: string): string {
  let out = '';
  let i = 0;
  let run = '';
  const flush = () => {
    if (run) out += `<m:r><m:t>${escapeXml(equationPreview(run))}</m:t></m:r>`;
    run = '';
  };
  while (i < source.length) {
    if (source.startsWith('\\frac', i)) {
      flush();
      const num = readBraceGroup(source, i + 5);
      const den = readBraceGroup(source, num.next);
      out += `<m:f><m:num>${ommlBody(num.text)}</m:num><m:den>${ommlBody(den.text)}</m:den></m:f>`;
      i = den.next;
    } else if (source.startsWith('\\sqrt', i)) {
      flush();
      const body = readBraceGroup(source, i + 5);
      out += `<m:rad><m:deg/><m:e>${ommlBody(body.text)}</m:e></m:rad>`;
      i = body.next;
    } else if (source[i] === '^' || source[i] === '_') {
      const script = readBraceGroup(source, i + 1);
      const base = run.slice(-1);
      run = run.slice(0, -1);
      flush();
      const tag = source[i] === '^' ? 'm:sSup' : 'm:sSub';
      const scriptTag = source[i] === '^' ? 'm:sup' : 'm:sub';
      out += `<${tag}><m:e>${ommlBody(base)}</m:e><${scriptTag}>${ommlBody(script.text)}</${scriptTag}></${tag}>`;
      i = script.next;
    } else {
      run += source[i];
      i += 1;
    }
  }
  flush();
  return out;
}

export function equationToOmml(source: string): string {
  return `<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${ommlBody(equationLinear(source))}</m:oMath>`;
}
