import { describe, expect, test } from 'bun:test';
import { defaultWorksheet } from '../../../packages/client/src/lib/kicad/default-worksheet';
import {
  parseFootprint,
  parsePrettyLibrary,
  serializeFootprint,
  serializePrettyLibrary,
} from '../../../packages/client/src/lib/kicad/library-files';
import { paperDimensions } from '../../../packages/client/src/lib/kicad/paper-dimensions';
import { parseDesignRules } from '../../../packages/client/src/lib/kicad/parse-design-rules';
import { parseSymbolLibraryText } from '../../../packages/client/src/lib/kicad/parse-symbol-library-text';
import { parseTitleBlock } from '../../../packages/client/src/lib/kicad/parse-title-block';
import { parseWorksheet } from '../../../packages/client/src/lib/kicad/parse-worksheet';
import { serializeDesignRules } from '../../../packages/client/src/lib/kicad/serialize-design-rules';
import { serializeSymbolLibrary } from '../../../packages/client/src/lib/kicad/serialize-symbol-library';
import { serializeTitleBlock } from '../../../packages/client/src/lib/kicad/serialize-title-block';
import { serializeWorksheet } from '../../../packages/client/src/lib/kicad/serialize-worksheet';
import { BUILTIN_SYMBOLS } from '../../../packages/client/src/lib/kicad/symbol-library';
import { validateDesignRules } from '../../../packages/client/src/lib/kicad/validate-design-rules';

describe('kicad library files', () => {
  test('.kicad_sym round-trips builtin symbols', () => {
    const text = serializeSymbolLibrary(BUILTIN_SYMBOLS.slice(0, 3));
    expect(text).toContain('kicad_symbol_lib');
    const parsed = parseSymbolLibraryText(text);
    expect(parsed.symbols).toHaveLength(3);
    expect(parsed.symbols[0]?.name).toBe(BUILTIN_SYMBOLS[0]?.name);
    expect(parsed.symbols[0]?.pins.length).toBe(BUILTIN_SYMBOLS[0]?.pins.length);
    expect(() => parseSymbolLibraryText('(footprint "X")')).toThrow();
  });

  test('.kicad_mod round-trips pads, graphics, models, preserved nodes', () => {
    const source = `(footprint "R_0603_1608Metric"
      (version 20240108) (generator "pcbnew") (layer "F.Cu")
      (descr "Resistor SMD 0603") (tags "resistor 0603") (attr smd)
      (fp_text reference "REF**" (at 0 -1.43) (layer "F.SilkS"))
      (fp_rect (start -1.17 -0.72) (end 1.17 0.72) (stroke (width 0.05) (type solid)) (fill none) (layer "F.CrtYd"))
      (pad "1" smd roundrect (at -0.8 0) (size 0.8 0.95) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.25))
      (pad "2" thru_hole circle (at 0.8 0) (size 1.6 1.6) (drill 0.8) (layers "*.Cu" "*.Mask"))
      (model "\${KICAD9_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_0603.step" (offset (xyz 0 0 0)))
      (future_field "keep-me"))`;
    const def = parseFootprint(source);
    expect(def.name).toBe('R_0603_1608Metric');
    expect(def.attributes).toEqual(['smd']);
    expect(def.pads).toHaveLength(2);
    expect(def.pads[0]?.roundrectRatio).toBe(0.25);
    expect(def.pads[1]?.drill).toBe(0.8);
    expect(def.courtyard?.width).toBeCloseTo(2.34);
    expect(def.models[0]).toContain('R_0603.step');
    const again = parseFootprint(serializeFootprint(def));
    expect(again.pads).toEqual(def.pads);
    expect(again.graphics.length).toBe(def.graphics.length);
    expect(serializeFootprint(def)).toContain('future_field');
  });

  test('.pretty directory parse/serialize with per-file errors', () => {
    const def = parseFootprint(
      '(footprint "LED_0805" (layer "F.Cu") (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu")))',
    );
    const files = serializePrettyLibrary([def]);
    expect(files[0]?.path).toBe('LED_0805.kicad_mod');
    const result = parsePrettyLibrary([
      ...files,
      { path: 'broken.kicad_mod', text: '(nope' },
      { path: 'notes.txt', text: 'ignored' },
    ]);
    expect(result.footprints).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
  });

  test('.kicad_dru parse/serialize/validate', () => {
    const text = `(version 1)
(rule "HV clearance"
  (condition "A.NetClass == 'HV'")
  (constraint clearance (min 2.5mm))
  (constraint creepage (min 3mm) (opt 4mm)))
(rule "diff pair" (condition "A.isCoupledDiffPair()") (constraint diff_pair_gap (opt 0.15mm)) (constraint skew (max 0.5mm)))`;
    const file = parseDesignRules(text);
    expect(file.rules).toHaveLength(2);
    expect(file.rules[0]?.constraints[0]).toEqual({ type: 'clearance', min: '2.5mm' });
    const again = parseDesignRules(serializeDesignRules(file));
    expect(again.rules).toEqual(file.rules);
    expect(validateDesignRules(file).ok).toBe(true);
    const bad = parseDesignRules(
      '(version 1) (rule "x" (constraint bogus (min 5mm) (max 1mm))) (rule "x" (constraint clearance (min soon)))',
    );
    const validation = validateDesignRules(bad);
    expect(validation.ok).toBe(false);
    expect(validation.errors.length).toBe(4);
  });

  test('.kicad_wks round-trips setup and title-block text', () => {
    const sheet = defaultWorksheet();
    const parsed = parseWorksheet(serializeWorksheet(sheet));
    expect(parsed.setup.textsize).toBe(1.5);
    expect(parsed.items.filter((i) => i.kind === 'tbtext').map((i) => i.text)).toContain(
      '${TITLE}',
    );
    expect(() => parseWorksheet('(kicad_sch)')).toThrow();
  });

  test('paper + title block round-trip', () => {
    const block = {
      paper: 'A3',
      portrait: true,
      title: 'PSU',
      date: '2026-12-27',
      revision: 'B',
      company: 'Dockflow',
      comments: ['first', '', 'third'],
    };
    const parsed = parseTitleBlock(`(kicad_sch ${serializeTitleBlock(block)})`);
    expect(parsed).toEqual(block);
    expect(paperDimensions('A4')).toEqual([297, 210]);
    expect(paperDimensions('A4', true)).toEqual([210, 297]);
  });
});
