import type { Board } from './board';
import { boardBounds } from './board-bounds';
import { bomFile } from './bom-file';
import type { OutputFile } from './manufacturing';
import { esc } from './manufacturing-outputs-esc';
import { f3 } from './manufacturing-outputs-f3';
import type { Schematic } from './schematic';

// --- Interactive HTML BOM -------------------------------------------------------
export function interactiveBomHtml(board: Board, schematic?: Schematic): OutputFile {
  const rows = board.footprints
    .filter((fp) => !fp.reference.startsWith('#'))
    .sort((a, b) => a.reference.localeCompare(b.reference, undefined, { numeric: true }))
    .map(
      (fp) =>
        `<tr data-ref="${esc(fp.reference)}"><td>${esc(fp.reference)}</td><td>${esc(fp.value)}</td><td>${esc(fp.libId)}</td><td>${fp.layer === 'B.Cu' ? 'bottom' : 'top'}</td></tr>`,
    )
    .join('\n');
  const rects = board.footprints
    .filter((fp) => !fp.reference.startsWith('#'))
    .map(
      (fp) =>
        `<rect id="fp-${esc(fp.reference)}" x="${f3(fp.x - fp.courtyardWidth / 2)}" y="${f3(fp.y - fp.courtyardHeight / 2)}" width="${f3(fp.courtyardWidth)}" height="${f3(fp.courtyardHeight)}" fill="none" stroke="#888"><title>${esc(fp.reference)} ${esc(fp.value)}</title></rect>`,
    )
    .join('\n');
  const bounds = boardBounds(board);
  const bom = schematic ? `<pre>${esc(bomFile(schematic).content)}</pre>` : '';
  return {
    filename: 'ibom.html',
    content: `<!doctype html><html><head><meta charset="utf-8"><title>Interactive BOM</title><style>body{font-family:sans-serif}tr:hover{background:#ffe9a8}.hl{stroke:red;stroke-width:.4}</style></head><body>
<h1>Interactive BOM</h1>
<svg viewBox="${f3(bounds.minX - 2)} ${f3(bounds.minY - 2)} ${f3(bounds.width + 4)} ${f3(bounds.height + 4)}" width="640">${rects}</svg>
<table><thead><tr><th>Ref</th><th>Value</th><th>Footprint</th><th>Side</th></tr></thead><tbody>
${rows}
</tbody></table>
${bom}
<script>document.querySelectorAll('tr[data-ref]').forEach(function(r){r.addEventListener('mouseenter',function(){var el=document.getElementById('fp-'+r.dataset.ref);if(el)el.classList.add('hl')});r.addEventListener('mouseleave',function(){var el=document.getElementById('fp-'+r.dataset.ref);if(el)el.classList.remove('hl')})});</script>
</body></html>
`,
  };
}
