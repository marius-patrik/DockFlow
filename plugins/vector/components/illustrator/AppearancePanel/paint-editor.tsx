import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { Button } from '@dockflow/lib/components/ui/button';
import { type Paint, type Swatch, solidPaint } from '../../../functions/illustrator/model';
import { paintBaseColor } from '../../../functions/illustrator/paint-base-color';
import { GradientEditor } from '../GradientEditor';
import { PatternEditor } from '../PatternEditor';
import { ColourReadout } from './colour-readout';
import { NumberField } from './number-field';

export function PaintEditor({
  paint,
  swatches,
  isStroke,
  onChange,
}: {
  paint: Paint;
  swatches: Swatch[];
  isStroke?: boolean;
  onChange: (paint: Paint) => void;
}) {
  return (
    <div className="space-y-2">
      <fieldset className="flex gap-1" aria-label="Paint type">
        {(['solid', 'gradient', 'pattern', 'none'] as const).map((type) => (
          <Button
            key={type}
            size="sm"
            variant={paint.type === type ? 'default' : 'outline'}
            className="h-7 flex-1 px-1 text-xs capitalize"
            onClick={() => {
              if (type === paint.type) return;
              if (type === 'solid')
                onChange(solidPaint(paintBaseColor(paint, swatches) ?? '#4f8ff7'));
              else if (type === 'none') onChange({ type: 'none' });
              else if (type === 'gradient')
                onChange({
                  type: 'gradient',
                  gradientType: 'linear',
                  angle: 0,
                  aspectRatio: 1,
                  stops: [
                    { offset: 0, color: paintBaseColor(paint, swatches) ?? '#4f8ff7', opacity: 1 },
                    { offset: 1, color: '#ffffff', opacity: 1 },
                  ],
                });
              else
                onChange({
                  type: 'pattern',
                  motif: 'stripes',
                  foreground: paintBaseColor(paint, swatches) ?? '#1971c2',
                  background: '#ffffff',
                  scale: 16,
                  rotation: 0,
                  offsetX: 0,
                  offsetY: 0,
                });
            }}
          >
            {type}
          </Button>
        ))}
      </fieldset>
      {paint.type === 'solid' && (
        <div className="space-y-2">
          <ColorPicker
            value={paint.color}
            label="Colour"
            onChange={(color) => onChange({ ...paint, color, swatchId: undefined })}
          />
          <ColourReadout color={paintBaseColor(paint, swatches) ?? paint.color} />
          {paint.swatchId && (
            <NumberField
              label="Tint %"
              value={paint.tint ?? 100}
              min={0}
              max={100}
              onChange={(tint) => onChange({ ...paint, tint })}
            />
          )}
        </div>
      )}
      {paint.type === 'gradient' && (
        <GradientEditor paint={paint} swatches={swatches} isStroke={isStroke} onChange={onChange} />
      )}
      {paint.type === 'pattern' && <PatternEditor paint={paint} onChange={onChange} />}
    </div>
  );
}
