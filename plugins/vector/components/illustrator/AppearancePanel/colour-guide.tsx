import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { useState } from 'react';
import type { HarmonyRule } from '../../../functions/illustrator/colour';
import { harmonyColors } from '../../../functions/illustrator/harmony-colors';
import {
  type Appearance,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from '../../../functions/illustrator/model';
import { paintBaseColor } from '../../../functions/illustrator/paint-base-color';
import { proxyPaint } from '../../../functions/illustrator/proxy-paint';
import { setProxyPaint } from '../../../functions/illustrator/set-proxy-paint';
import { HARMONY_RULES } from './part-01';

export function ColourGuide({
  doc,
  node,
  onAppearance,
}: {
  doc: VectorDocument;
  node: VectorNode | null;
  onAppearance: (appearance: Appearance) => void;
}) {
  const [rule, setRule] = useState<HarmonyRule>('complementary');
  const base =
    (node && paintBaseColor(proxyPaint(node.appearance, 'fill'), doc.swatches)) || '#4f8ff7';
  const colors = harmonyColors(base, rule);
  return (
    <div className="space-y-1 border-t pt-2">
      <div className="flex items-center gap-2">
        <p className="text-xs font-medium">Colour Guide</p>
        <ChoiceSelect
          className="h-7 rounded border bg-background px-1 text-xs capitalize"
          aria-label="Harmony rule"
          value={rule}
          onValueChange={(event) => setRule(event as HarmonyRule)}
        >
          {HARMONY_RULES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </ChoiceSelect>
      </div>
      <div className="flex gap-1">
        {colors.map((color) => (
          <Tip key={color} content={color}>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={`Harmony colour ${color}`}
              className="h-8 flex-1 rounded border"
              style={{ background: color }}
              onClick={() => {
                if (node) onAppearance(setProxyPaint(node.appearance, 'fill', solidPaint(color)));
              }}
            />
          </Tip>
        ))}
      </div>
    </div>
  );
}
