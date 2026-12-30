import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BrushAsset, BrushAssetMode } from '@/lib/blender/brush-assets';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';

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
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted
    ? collectFormErrors([
        {
          fieldId: 'blender-brush-asset-name',
          label: 'Brush name',
          message: name.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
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
      <FormErrorSummary errors={errors} />
      <div className="space-y-1">
        <label htmlFor="blender-brush-asset-name" className="block text-xs text-muted-foreground">
          Brush name
          <RequiredMark />
        </label>
        <div className="flex gap-1">
          <Input
            id="blender-brush-asset-name"
            value={name}
            placeholder="Save current brush as…"
            aria-required
            aria-invalid={errors.length > 0 || undefined}
            aria-describedby={errors.length > 0 ? 'blender-brush-asset-name-error' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSubmitted(true);
              if (!name.trim()) {
                focusFormField('blender-brush-asset-name');
                return;
              }
              onSave(name.trim());
              setName('');
              setSubmitted(false);
            }}
          >
            Save
          </Button>
        </div>
        {errors[0] ? (
          <p id="blender-brush-asset-name-error" className="text-xs text-destructive">
            {errors[0].message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
