import { equationLinear } from './equation-linear';
import { escapeXml } from './equations-escape-xml';
import { readBraceGroup } from './equations-read-brace-group';
import { equationPreview } from './symbols';

function mathMlBody(source: string): string {
  let out = '';
  let i = 0;
  let run = '';
  const flush = () => {
    if (run.trim()) out += `<mtext>${escapeXml(equationPreview(run.trim()))}</mtext>`;
    run = '';
  };
  while (i < source.length) {
    if (source.startsWith('\\frac', i)) {
      flush();
      const num = readBraceGroup(source, i + 5);
      const den = readBraceGroup(source, num.next);
      out += `<mfrac><mrow>${mathMlBody(num.text)}</mrow><mrow>${mathMlBody(den.text)}</mrow></mfrac>`;
      i = den.next;
    } else if (source.startsWith('\\sqrt', i)) {
      flush();
      const body = readBraceGroup(source, i + 5);
      out += `<msqrt><mrow>${mathMlBody(body.text)}</mrow></msqrt>`;
      i = body.next;
    } else if (source[i] === '^' || source[i] === '_') {
      const script = readBraceGroup(source, i + 1);
      const base = run.trim().slice(-1);
      run = run.trim().slice(0, -1);
      flush();
      const tag = source[i] === '^' ? 'msup' : 'msub';
      out += `<${tag}><mrow>${mathMlBody(base)}</mrow><mrow>${mathMlBody(script.text)}</mrow></${tag}>`;
      i = script.next;
    } else {
      run += source[i];
      i += 1;
    }
  }
  flush();
  return out;
}

export function equationToMathMl(source: string, display = false): string {
  return `<math xmlns="http://www.w3.org/1998/Math/MathML"${display ? ' display="block"' : ''}><mrow>${mathMlBody(equationLinear(source))}</mrow></math>`;
}
