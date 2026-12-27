import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BrushAsset, BrushAssetMode } from '@/lib/blender/brush-assets';

/** Brush asset shelf (slice 19): per-mode saved brushes +
 * built-in starters. Apply loads the brush (and switches mode in
 * the panel); save stores the current brush under a name in the
 * scene document; built-ins can be applied but not deleted —
 * saving one makes a user copy. */
interface Props {
  assets: BrushAsset[];
  mode: BrushAssetMode;
  onApply: (asset: BrushAsset) => void;
  onSave: (name: string) => void;
  onDelete: (assetId: string) => void;
}

export function BrushAssetShelf({ assets, mode, onApply, onSave, onDelete }: Props) {
  const [name, setName] = useState('');
  const visible = assets.filter((asset) => asset.mode === mode);
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Brush assets</p>
      <div className="flex flex-wrap gap-1">
        {visible.map((asset) => (
          <span key={asset.id} className="inline-flex items-center gap-0.5">
            <Button size="sm" variant="outline" onClick={() => onApply(asset)}>
              {asset.name}
            </Button>
            {!asset.id.startsWith('builtin:') && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Delete brush asset ${asset.name}`}
                onClick={() => onDelete(asset.id)}
              >
                ×
              </Button>
            )}
          </span>
        ))}
        {visible.length === 0 && (
          <p className="text-xs text-muted-foreground">No saved brushes for this mode yet.</p>
        )}
      </div>
      <div className="flex gap-1">
        <Input
          value={name}
          placeholder="Save current brush as…"
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={!name.trim()}
          onClick={() => {
            onSave(name.trim());
            setName('');
          }}
        >
          Save
        </Button>
      </div>
    </div>
  );
}
