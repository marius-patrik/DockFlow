import { Input } from '@dockflow/lib/components/ui/input';
import { WIDTH_PROFILES } from '../../../functions/illustrator/brushes';
import type { AppearanceItem, VectorDocument } from '../../../functions/illustrator/model';
import { NumberField } from './number-field';

export function StrokeEditor({
  doc,
  item,
  onChange,
}: {
  doc: VectorDocument;
  item: AppearanceItem;
  onChange: (item: AppearanceItem) => void;
}) {
  const style = item.stroke;
  if (!style) return null;
  const patch = (next: Partial<typeof style>) =>
    onChange({ ...item, stroke: { ...style, ...next } });
  const selectClass = 'h-7 rounded border bg-background px-1 text-xs';
  return (
    <div className="space-y-2 border-t pt-2">
      <div className="flex flex-wrap items-center gap-2">
        <NumberField
          label="Weight"
          value={style.weight}
          min={0.1}
          max={200}
          step={0.5}
          onChange={(weight) => patch({ weight })}
        />
        <select
          className={selectClass}
          aria-label="Stroke align"
          value={style.align}
          onChange={(event) => patch({ align: event.target.value as typeof style.align })}
        >
          <option value="center">Align centre</option>
          <option value="inside">Align inside</option>
          <option value="outside">Align outside</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={selectClass}
          aria-label="Line cap"
          value={style.cap}
          onChange={(event) => patch({ cap: event.target.value as typeof style.cap })}
        >
          <option value="butt">Butt cap</option>
          <option value="round">Round cap</option>
          <option value="projecting">Projecting cap</option>
        </select>
        <select
          className={selectClass}
          aria-label="Line join"
          value={style.join}
          onChange={(event) => patch({ join: event.target.value as typeof style.join })}
        >
          <option value="miter">Miter join</option>
          <option value="round">Round join</option>
          <option value="bevel">Bevel join</option>
        </select>
        <NumberField
          label="Miter"
          value={style.miterLimit}
          min={1}
          max={100}
          onChange={(miterLimit) => patch({ miterLimit })}
        />
      </div>
      <label
        htmlFor="appearance-dash-pattern"
        className="flex items-center gap-1 text-xs text-muted-foreground"
      >
        Dash
        <Input
          className="h-7 flex-1 px-1 text-xs"
          id="appearance-dash-pattern"
          aria-label="Dash pattern"
          placeholder="solid — e.g. 8 4 2 4"
          value={style.dash.join(' ')}
          onChange={(event) =>
            patch({
              dash: event.target.value
                .split(/[\s,]+/)
                .filter(Boolean)
                .map(Number)
                .filter((v) => Number.isFinite(v) && v >= 0),
            })
          }
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <NumberField
          label="Dash offset"
          value={style.dashOffset}
          onChange={(dashOffset) => patch({ dashOffset })}
        />
        <select
          className={selectClass}
          aria-label="Dash alignment"
          value={style.dashAlign ?? 'none'}
          onChange={(event) => patch({ dashAlign: event.target.value as 'none' | 'corners' })}
        >
          <option value="none">Preserve exact dash lengths</option>
          <option value="corners">Align dashes to corners and ends</option>
        </select>
        {(['arrowStart', 'arrowEnd'] as const).map((key) => (
          <select
            key={key}
            className={selectClass}
            aria-label={key === 'arrowStart' ? 'Start arrowhead' : 'End arrowhead'}
            value={style[key]}
            onChange={(event) => patch({ [key]: event.target.value as typeof style.arrowStart })}
          >
            <option value="none">{key === 'arrowStart' ? 'Start: none' : 'End: none'}</option>
            <option value="triangle">Triangle</option>
            <option value="circle">Circle</option>
            <option value="diamond">Diamond</option>
            <option value="bar">Bar</option>
          </select>
        ))}
        <NumberField
          label="Arrow scale"
          value={style.arrowScale}
          min={0.1}
          max={5}
          step={0.1}
          onChange={(arrowScale) => patch({ arrowScale })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={selectClass}
          aria-label="Width profile"
          value={style.widthProfile ?? ''}
          onChange={(event) => {
            const name = event.target.value;
            const profile =
              WIDTH_PROFILES.find((entry) => entry.name === name) ??
              doc.widthProfiles.find((entry) => entry.name === name);
            patch({
              widthProfile: name || undefined,
              widthPoints: profile?.points.length ? profile.points : undefined,
            });
          }}
        >
          <option value="">Uniform width</option>
          {[
            ...WIDTH_PROFILES.map((entry) => entry.name),
            ...doc.widthProfiles.map((e) => e.name),
          ].map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          className={selectClass}
          aria-label="Brush"
          value={item.brushId ?? ''}
          onChange={(event) => onChange({ ...item, brushId: event.target.value || undefined })}
        >
          <option value="">No brush</option>
          {doc.brushes.map((brush) => (
            <option key={brush.id} value={brush.id}>
              {brush.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
