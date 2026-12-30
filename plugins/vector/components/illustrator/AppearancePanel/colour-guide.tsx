import { useState } from 'react';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import type { HarmonyRule } from '@/lib/illustrator/colour';
import { harmonyColors } from '@/lib/illustrator/harmony-colors';
import {
  type Appearance,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';
import { paintBaseColor } from '@/lib/illustrator/paint-base-color';
import { proxyPaint } from '@/lib/illustrator/proxy-paint';
import { setProxyPaint } from '@/lib/illustrator/set-proxy-paint';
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
        <select
          className="h-7 rounded border bg-background px-1 text-xs capitalize"
          aria-label="Harmony rule"
          value={rule}
          onChange={(event) => setRule(event.target.value as HarmonyRule)}
        >
          {HARMONY_RULES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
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
