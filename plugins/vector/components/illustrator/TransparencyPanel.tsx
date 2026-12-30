import { Button } from '@dockflow/lib/components/ui/button';
import { expandAppearance } from '../../functions/illustrator/evaluate';
import { flattenTransparency } from '../../functions/illustrator/flatten-transparency';
import { makeClippingMask } from '../../functions/illustrator/make-clipping-mask';
import { makeOpacityMask } from '../../functions/illustrator/make-opacity-mask';
import {
  BLEND_MODES,
  type BlendMode,
  type VectorDocument,
  type VectorNode,
} from '../../functions/illustrator/model';
import { releaseClippingMask } from '../../functions/illustrator/release-clipping-mask';
import { releaseOpacityMask } from '../../functions/illustrator/release-opacity-mask';
import { setOpacityMaskOptions } from '../../functions/illustrator/set-opacity-mask-options';
import { setTransparency } from '../../functions/illustrator/set-transparency';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

/** Transparency panel (parity §16): opacity/blend, masks, grid. */
export function TransparencyPanel({
  doc,
  selection,
  onDoc,
  onStatus,
  onEditGroup,
}: {
  doc: VectorDocument;
  selection: VectorNode[];
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
  onEditGroup: (groupId: string, part: 'contents' | 'mask' | 'clip') => void;
}) {
  const selected = selection[0] ?? null;
  const ids = selection.map((n) => n.id);
  const clipGroup = selection.find((n) => n.kind === 'group' && n.clip);
  const maskGroup = selection.find((n) => n.kind === 'group' && n.opacityMask);
  return (
    <div className={panelSection}>
      <p className={panelHeading}>Transparency</p>
      {selected ? (
        <div className="space-y-1">
          <label className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">Opacity</span>
            <span className="flex items-center gap-1">
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(selected.appearance.opacity * 100)}
                aria-label="Opacity"
                onChange={(e) =>
                  onDoc(setTransparency(doc, ids, { opacity: Number(e.target.value) / 100 }))
                }
              />
              <span className="w-9 text-end">{Math.round(selected.appearance.opacity * 100)}%</span>
            </span>
          </label>
          <Sel
            label="Blend mode"
            value={(selected.appearance.blendMode ?? 'normal') as BlendMode}
            options={BLEND_MODES.map((mode) => [mode, mode] as [BlendMode, string])}
            onCommit={(v) => onDoc(setTransparency(doc, ids, { blendMode: v }))}
          />
          {(
            [
              ['isolateBlending', 'Isolate blending'],
              ['knockoutGroup', 'Knockout group'],
              ['knockout', 'Knockout shape'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{label}</span>
              <input
                type="checkbox"
                checked={selected.appearance[key] ?? false}
                onChange={(e) => onDoc(setTransparency(doc, ids, { [key]: e.target.checked }))}
              />
            </label>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Select artwork to set opacity and blending.</p>
      )}
      <div className="space-y-1">
        <p className={panelHeading}>Clipping mask</p>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            disabled={selection.length < 2}
            onClick={() => {
              onDoc(makeClippingMask(doc, ids));
              onStatus('Clipping mask made (top object clips)');
            }}
          >
            Make (Ctrl+7)
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!clipGroup}
            onClick={() => clipGroup && onDoc(releaseClippingMask(doc, [clipGroup.id]))}
          >
            Release
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!clipGroup}
            onClick={() => clipGroup && onEditGroup(clipGroup.id, 'clip')}
          >
            Edit clipping path
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!clipGroup}
            onClick={() => clipGroup && onEditGroup(clipGroup.id, 'contents')}
          >
            Edit contents
          </Button>
        </div>
      </div>
      <div className="space-y-1">
        <p className={panelHeading}>Opacity mask</p>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            disabled={selection.length < 2}
            onClick={() => {
              onDoc(makeOpacityMask(doc, ids));
              onStatus('Opacity mask made (top object is the mask)');
            }}
          >
            Make mask
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!maskGroup}
            onClick={() => maskGroup && onDoc(releaseOpacityMask(doc, [maskGroup.id]))}
          >
            Release
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!maskGroup}
            onClick={() => maskGroup && onEditGroup(maskGroup.id, 'mask')}
          >
            Edit mask
          </Button>
        </div>
        {maskGroup?.kind === 'group' && maskGroup.opacityMask && (
          <div className="space-y-1">
            {(
              [
                ['clip', 'Clip'],
                ['invert', 'Invert mask'],
                ['linked', 'Link mask transform'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{label}</span>
                <input
                  type="checkbox"
                  checked={maskGroup.opacityMask?.[key] ?? false}
                  onChange={(e) =>
                    onDoc(setOpacityMaskOptions(doc, maskGroup.id, { [key]: e.target.checked }))
                  }
                />
              </label>
            ))}
          </div>
        )}
      </div>
      <div className="space-y-1">
        <p className={panelHeading}>Transparency grid</p>
        <label className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Show grid</span>
          <input
            type="checkbox"
            checked={doc.transparencyGrid.show}
            onChange={(e) =>
              onDoc({
                ...doc,
                transparencyGrid: { ...doc.transparencyGrid, show: e.target.checked },
              })
            }
          />
        </label>
        <Num
          label="Grid size"
          value={doc.transparencyGrid.size}
          onCommit={(v) =>
            onDoc({ ...doc, transparencyGrid: { ...doc.transparencyGrid, size: Math.max(4, v) } })
          }
        />
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={selection.length === 0}
          onClick={() => onDoc(expandAppearance(doc, ids))}
        >
          Expand appearance
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            onDoc(flattenTransparency(doc, 'high'));
            onStatus('Transparency flattened (high resolution preset)');
          }}
        >
          Flatten transparency
        </Button>
      </div>
    </div>
  );
}
