import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useState } from 'react';
import {
  type Appearance,
  newId,
  type Paint,
  type Swatch,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from '../../../functions/illustrator/model';
import { paintBaseColor } from '../../../functions/illustrator/paint-base-color';
import { proxyPaint } from '../../../functions/illustrator/proxy-paint';
import { setProxyPaint } from '../../../functions/illustrator/set-proxy-paint';
import { ColourGuide } from './colour-guide';
import { ColourReadout } from './colour-readout';

export function SwatchesPanel({
  doc,
  node,
  onDoc,
  onAppearance,
  onStatus,
}: {
  doc: VectorDocument;
  node: VectorNode | null;
  onDoc: (doc: VectorDocument) => void;
  onAppearance: (appearance: Appearance) => void;
  onStatus: (status: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sortByName, setSortByName] = useState(false);
  const swatches = sortByName
    ? [...doc.swatches].sort((a, b) => a.name.localeCompare(b.name))
    : doc.swatches;
  const applySwatch = (swatch: Swatch, target: 'fill' | 'stroke') => {
    if (!node) {
      onStatus('Select artwork to apply a swatch');
      return;
    }
    const paint: Paint =
      swatch.kind === 'gradient' || swatch.kind === 'pattern'
        ? (swatch.paint ?? solidPaint(swatch.color))
        : { type: 'solid', color: swatch.color, swatchId: swatch.id, tint: 100 };
    onAppearance(setProxyPaint(node.appearance, target, paint));
  };
  return (
    <div className="space-y-2 p-2">
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => {
            const fill = node
              ? paintBaseColor(proxyPaint(node.appearance, 'fill'), doc.swatches)
              : null;
            const color = fill ?? '#4f8ff7';
            onDoc({
              ...doc,
              swatches: [
                ...doc.swatches,
                {
                  id: newId('swatch'),
                  name: color.toUpperCase(),
                  color,
                  kind: 'process',
                  global: true,
                },
              ],
            });
          }}
        >
          New global swatch
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          aria-pressed={sortByName}
          onClick={() => setSortByName(!sortByName)}
        >
          Sort by name
        </Button>
      </div>
      {doc.recentColors.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Recent</p>
          <div className="flex flex-wrap gap-1">
            {doc.recentColors.map((color) => (
              <Tip key={color} content={color}>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  aria-label={`Recent colour ${color}`}
                  className="size-6 rounded border"
                  style={{ background: color }}
                  onClick={() => {
                    if (node)
                      onAppearance(setProxyPaint(node.appearance, 'fill', solidPaint(color)));
                  }}
                />
              </Tip>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-5 gap-1">
        {swatches.map((swatch) => (
          <Tip
            key={swatch.id}
            content={`${swatch.name}${swatch.global ? ' (global)' : ''}${swatch.kind === 'spot' ? ' (spot)' : ''} — click fill, Alt-click stroke, double-click edit`}
          >
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={`Swatch ${swatch.name}`}
              className="relative aspect-square rounded border"
              style={{
                background:
                  swatch.kind === 'gradient' && swatch.paint?.type === 'gradient'
                    ? `linear-gradient(90deg, ${swatch.paint.stops.map((s) => s.color).join(', ')})`
                    : swatch.color,
              }}
              onClick={(event) => applySwatch(swatch, event.altKey ? 'stroke' : 'fill')}
              onDoubleClick={() => setEditingId(editingId === swatch.id ? null : swatch.id)}
            >
              {swatch.global && (
                <span className="absolute right-0 bottom-0 size-1.5 rounded-full bg-white ring-(length:--border-width) ring-black/40" />
              )}
            </Button>
          </Tip>
        ))}
      </div>
      {editingId &&
        (() => {
          const swatch = doc.swatches.find((s) => s.id === editingId);
          if (!swatch) return null;
          const patch = (next: Partial<Swatch>) =>
            onDoc({
              ...doc,
              swatches: doc.swatches.map((s) => (s.id === swatch.id ? { ...s, ...next } : s)),
            });
          return (
            <div className="space-y-2 rounded border p-2">
              <Input
                value={swatch.name}
                aria-label="Swatch name"
                className="h-7 text-xs"
                onChange={(event) => patch({ name: event.target.value })}
              />
              <ColorPicker
                value={swatch.color}
                label="Swatch colour"
                onChange={(color) => patch({ color })}
              />
              <ColourReadout color={swatch.color} />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1">
                  <Checkbox
                    checked={swatch.global}
                    onCheckedChange={(event) => patch({ global: event })}
                  />
                  Global
                </label>
                <ChoiceSelect
                  className="h-7 rounded border bg-background px-1 text-xs"
                  aria-label="Swatch kind"
                  value={swatch.kind}
                  onValueChange={(event) => patch({ kind: event as Swatch['kind'] })}
                >
                  <option value="process">Process</option>
                  <option value="spot">Spot</option>
                  <option value="gradient">Gradient</option>
                  <option value="pattern">Pattern</option>
                </ChoiceSelect>
                <Input
                  value={swatch.group ?? ''}
                  placeholder="Group"
                  aria-label="Swatch group"
                  className="h-7 w-24 text-xs"
                  onChange={(event) => patch({ group: event.target.value || undefined })}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() =>
                    onDoc({
                      ...doc,
                      swatches: [
                        ...doc.swatches,
                        { ...swatch, id: newId('swatch'), name: `${swatch.name} copy` },
                      ],
                    })
                  }
                >
                  Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => {
                    onDoc({ ...doc, swatches: doc.swatches.filter((s) => s.id !== swatch.id) });
                    setEditingId(null);
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          );
        })()}
      <ColourGuide doc={doc} node={node} onAppearance={onAppearance} />
    </div>
  );
}
