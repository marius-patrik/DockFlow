import { ArrowDown, ArrowUp, Plus, X } from '@dockflow/lib/components/AnimatedIcon';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@dockflow/lib/components/ui/select';
import { Slider } from '@dockflow/lib/components/ui/slider';
import { Switch } from '@dockflow/lib/components/ui/switch';
import type { ThemeVariable } from '@dockflow/lib/theme';
import { THEME_VARIABLES } from '@dockflow/lib/theme-registry';
import { useState } from 'react';
import { classifyThemeVar } from '../functions/theme-var-editor/classify-theme-var';
import { createDefaultShadowLayer } from '../functions/theme-var-editor/create-default-shadow-layer';
import { EASING_PRESETS } from '../functions/theme-var-editor/easing-presets';
import { FONT_FEATURES } from '../functions/theme-var-editor/font-features';
import { parseEasing } from '../functions/theme-var-editor/parse-easing';
import { FILTER_FUNCTIONS, parseFilter } from '../functions/theme-var-editor/parse-filter';
import { parseFontFeatures } from '../functions/theme-var-editor/parse-font-features';
import { parseFontStack } from '../functions/theme-var-editor/parse-font-stack';
import { parseLengthExpression } from '../functions/theme-var-editor/parse-length-expression';
import { parseShadow } from '../functions/theme-var-editor/parse-shadow';
import { serializeEasing } from '../functions/theme-var-editor/serialize-easing';
import { serializeFilter } from '../functions/theme-var-editor/serialize-filter';
import { serializeFontFeatures } from '../functions/theme-var-editor/serialize-font-features';
import { serializeFontStack } from '../functions/theme-var-editor/serialize-font-stack';
import { serializeLengthExpression } from '../functions/theme-var-editor/serialize-length-expression';
import { serializeShadow } from '../functions/theme-var-editor/serialize-shadow';
import type { ShadowLayer } from '../functions/theme-var-editor/types';

/**
 * Structured editor for text/font/shadow theme variables (styling §A,
 * .agents/notes/requirements/styling-structured-editors.md): keyword selects, shadow
 * layers, font stacks, easing curves, filter amounts, OpenType
 * toggles and length expressions — with a Raw toggle so every CSS
 * value stays expressible. Colour/length/number vars keep their
 * existing controls in ThemeEditor.
 */
export function ThemeVarStructuredEditor({
  variable,
  value,
  onChange,
}: {
  variable: ThemeVariable;
  value: string;
  onChange: (value: string) => void;
}) {
  const [raw, setRaw] = useState(false);
  const classification = classifyThemeVar(variable);
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0">
        {raw ? (
          <Input
            value={value}
            className="w-72 font-mono text-xs"
            aria-label={`${variable.label} raw value`}
            onChange={(event) => onChange(event.target.value)}
          />
        ) : classification.kind === 'enum' ? (
          <EnumEditor options={classification.options ?? []} value={value} onChange={onChange} />
        ) : classification.kind === 'shadow' ? (
          <ShadowEditor value={value} onChange={onChange} />
        ) : classification.kind === 'font-stack' ? (
          <FontStackEditor value={value} onChange={onChange} />
        ) : classification.kind === 'easing' ? (
          <EasingEditor value={value} onChange={onChange} />
        ) : classification.kind === 'filter' ? (
          <FilterEditor value={value} onChange={onChange} />
        ) : classification.kind === 'font-features' ? (
          <FontFeaturesEditor value={value} onChange={onChange} />
        ) : (
          <LengthExpressionEditor value={value} onChange={onChange} />
        )}
      </div>
      <Tip content={raw ? 'Structured editor' : 'Edit raw CSS value'}>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 px-1.5 font-mono text-caption"
          aria-pressed={raw}
          onClick={() => setRaw((previous) => !previous)}
        >
          raw
        </Button>
      </Tip>
    </div>
  );
}

function EnumEditor({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const allOptions = options.includes(value) ? options : [value, ...options];
  return (
    <Select value={value} onValueChange={(next) => next && onChange(next)}>
      <SelectTrigger className="w-44" aria-label="Keyword value">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {allOptions.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Stable React identities for editable rows whose data model carries no
 * id (the value round-trips through a serialized string / parent state).
 * Ids are kept in step with add/remove/move by the handlers below, and
 * length-adjusted during render when the list changes externally, so a
 * row's inputs keep focus and state while its content is edited.
 */
function useStableRowIds(count: number) {
  const [ids, setIds] = useState<string[]>(() =>
    Array.from({ length: count }, () => crypto.randomUUID()),
  );
  if (ids.length !== count) {
    setIds(
      ids.length < count
        ? [...ids, ...Array.from({ length: count - ids.length }, () => crypto.randomUUID())]
        : ids.slice(0, count),
    );
  }
  return [ids, setIds] as const;
}

const SHADOW_REFERENCES = THEME_VARIABLES.filter(
  (variable) => classifyThemeVar(variable).kind === 'shadow',
).map((variable) => variable.name);

function ShadowEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const layers = parseShadow(value);
  const [layerIds, setLayerIds] = useStableRowIds(layers?.length ?? 0);
  if (!layers) {
    // none / var(--…) reference: pick another shadow var, none, or
    // start custom layers.
    return (
      <div className="flex items-center gap-2">
        <Select value={value} onValueChange={(next) => next && onChange(next)}>
          <SelectTrigger className="w-56 font-mono text-xs" aria-label="Shadow reference">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">none</SelectItem>
            {SHADOW_REFERENCES.map((name) => (
              <SelectItem key={name} value={`var(${name})`}>
                var({name})
              </SelectItem>
            ))}
            {value !== 'none' && !value.startsWith('var(') ? (
              <SelectItem value={value}>{value}</SelectItem>
            ) : null}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange(serializeShadow([createDefaultShadowLayer(4, 12, 40)]))}
        >
          Custom layers
        </Button>
      </div>
    );
  }
  const update = (next: ShadowLayer[]) => onChange(serializeShadow(next));
  const patch = (index: number, changes: Partial<ShadowLayer>) =>
    update(layers.map((layer, i) => (i === index ? { ...layer, ...changes } : layer)));
  return (
    <div className="grid gap-1.5">
      {layers.map((layer, index) => (
        <div key={layerIds[index]} className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Checkbox
              checked={layer.inset}
              onCheckedChange={(checked) => patch(index, { inset: checked === true })}
            />
            inset
          </div>
          {(['x', 'y', 'blur', 'spread'] as const).map((field) => (
            <div key={field} className="flex items-center gap-1 text-xs text-muted-foreground">
              {field}
              <NumericInput
                value={layer[field]}
                className="w-16 font-mono text-xs"
                aria-label={`Shadow ${field}`}
                onChange={(value) => patch(index, { [field]: value })}
              />
            </div>
          ))}
          <ColorPicker
            value={layer.color || createDefaultShadowLayer(0, 0, 40).color}
            label="Shadow colour"
            inputClassName="w-44"
            onChange={(color) => patch(index, { color })}
          />
          <Tip content="Remove layer" consequence="The shadow layer leaves this theme value.">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Remove layer"
              className="size-7"
              onClick={() => {
                setLayerIds(layerIds.filter((_, i) => i !== index));
                update(layers.filter((_, i) => i !== index));
              }}
            >
              <X className="size-3.5" />
            </Button>
          </Tip>
        </div>
      ))}
      <div>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => {
            setLayerIds([...layerIds, crypto.randomUUID()]);
            update([...layers, createDefaultShadowLayer(2, 6, 30)]);
          }}
        >
          <Plus className="size-3.5" /> Add layer
        </Button>
      </div>
    </div>
  );
}

const GENERIC_FAMILIES = ['sans-serif', 'serif', 'monospace', 'system-ui', 'ui-monospace'];

function FontStackEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const families = parseFontStack(value);
  const [familyIds, setFamilyIds] = useStableRowIds(families?.length ?? 0);
  if (!families) {
    const references = THEME_VARIABLES.filter((variable) => variable.type === 'font').map(
      (variable) => variable.name,
    );
    return (
      <div className="flex items-center gap-2">
        <Select value={value} onValueChange={(next) => next && onChange(next)}>
          <SelectTrigger className="w-52 font-mono text-xs" aria-label="Font reference">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {references.map((name) => (
              <SelectItem key={name} value={`var(${name})`}>
                var({name})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" onClick={() => onChange('Inter, sans-serif')}>
          Custom stack
        </Button>
      </div>
    );
  }
  const update = (next: string[]) => onChange(serializeFontStack(next));
  const move = (index: number, delta: number) => {
    const next = [...families];
    const [moved] = next.splice(index, 1);
    if (moved === undefined) return;
    next.splice(index + delta, 0, moved);
    const nextIds = [...familyIds];
    const [movedId] = nextIds.splice(index, 1);
    if (movedId !== undefined) nextIds.splice(index + delta, 0, movedId);
    setFamilyIds(nextIds);
    update(next);
  };
  const addFamily = (family: string) => {
    setFamilyIds([...familyIds, crypto.randomUUID()]);
    update([...families, family]);
  };
  return (
    <div className="grid gap-1.5">
      <p className="text-sm" style={{ fontFamily: value }}>
        The quick brown fox jumps over the lazy dog 0123456789
      </p>
      {families.map((family, index) => (
        <div key={familyIds[index]} className="flex items-center gap-1.5">
          <Input
            value={family}
            className="w-52 text-xs"
            aria-label={`Font family ${index + 1}`}
            onChange={(event) =>
              update(families.map((entry, i) => (i === index ? event.target.value : entry)))
            }
          />
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Move family up"
            disabled={index === 0}
            onClick={() => move(index, -1)}
          >
            <ArrowUp className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Move family down"
            disabled={index === families.length - 1}
            onClick={() => move(index, 1)}
          >
            <ArrowDown className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Remove family"
            disabled={families.length === 1}
            onClick={() => {
              setFamilyIds(familyIds.filter((_, i) => i !== index));
              update(families.filter((_, i) => i !== index));
            }}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => addFamily('sans-serif')}
        >
          <Plus className="size-3.5" /> Add family
        </Button>
        {GENERIC_FAMILIES.filter((generic) => !families.includes(generic)).map((generic) => (
          <Button
            key={generic}
            size="sm"
            variant="ghost"
            className="h-7 font-mono text-caption"
            onClick={() => addFamily(generic)}
          >
            + {generic}
          </Button>
        ))}
      </div>
    </div>
  );
}

function EasingEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const curve = parseEasing(value);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={value} onValueChange={(next) => next && onChange(next)}>
        <SelectTrigger className="w-44" aria-label="Easing preset">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {EASING_PRESETS.map((preset) => (
            <SelectItem key={preset.value} value={preset.value}>
              {preset.label}
            </SelectItem>
          ))}
          {!EASING_PRESETS.some((preset) => preset.value === value) ? (
            <SelectItem value={value}>{value}</SelectItem>
          ) : null}
        </SelectContent>
      </Select>
      {curve
        ? (['x1', 'y1', 'x2', 'y2'] as const).map((field) => (
            <div key={field} className="flex items-center gap-1 text-xs text-muted-foreground">
              {field}
              <NumericInput
                step={0.05}
                value={curve[field]}
                className="w-20 font-mono text-xs"
                aria-label={`Easing ${field}`}
                onChange={(value) =>
                  onChange(
                    serializeEasing({
                      ...curve,
                      [field]: value,
                    }),
                  )
                }
              />
            </div>
          ))
        : null}
    </div>
  );
}

function FilterEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const filter = parseFilter(value);
  if (!filter) {
    return (
      <div className="flex items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground">{value}</span>
        <Button size="sm" variant="outline" onClick={() => onChange('brightness(1)')}>
          Custom filter
        </Button>
      </div>
    );
  }
  const spec = FILTER_FUNCTIONS.find((entry) => entry.fn === filter.fn);
  return (
    <div className="flex items-center gap-2">
      <Select
        value={filter.fn}
        onValueChange={(next) => {
          const nextSpec = FILTER_FUNCTIONS.find((entry) => entry.fn === next);
          if (nextSpec) {
            onChange(
              serializeFilter({
                fn: nextSpec.fn,
                amount: Math.min(Math.max(filter.amount, nextSpec.min), nextSpec.max),
                unit: nextSpec.unit,
              }),
            );
          }
        }}
      >
        <SelectTrigger className="w-36" aria-label="Filter function">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FILTER_FUNCTIONS.map((entry) => (
            <SelectItem key={entry.fn} value={entry.fn}>
              {entry.fn}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Slider
        className="w-32"
        value={[filter.amount]}
        min={spec?.min ?? 0}
        max={spec?.max ?? 2}
        step={spec?.step ?? 0.05}
        aria-label="Filter amount"
        onValueChange={(next) => {
          const first = Array.isArray(next) ? next[0] : next;
          if (typeof first === 'number') onChange(serializeFilter({ ...filter, amount: first }));
        }}
      />
      <span className="font-mono text-xs text-muted-foreground">
        {filter.amount}
        {filter.unit}
      </span>
    </div>
  );
}

function FontFeaturesEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const features = parseFontFeatures(value);
  if (!features) {
    return (
      <div className="flex items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground">{value}</span>
        <Button size="sm" variant="outline" onClick={() => onChange('normal')}>
          Custom features
        </Button>
      </div>
    );
  }
  return (
    <div className="grid max-w-xl grid-cols-2 gap-x-4 gap-y-1.5">
      {FONT_FEATURES.map((feature) => (
        <div key={feature.tag} className="flex items-center justify-between gap-2 text-xs">
          <span>
            {feature.label} <span className="font-mono text-muted-foreground">{feature.tag}</span>
          </span>
          <Switch
            checked={features[feature.tag] === true}
            aria-label={feature.label}
            onCheckedChange={(checked) =>
              onChange(serializeFontFeatures({ ...features, [feature.tag]: checked }))
            }
          />
        </div>
      ))}
    </div>
  );
}

const LENGTH_UNITS = ['px', 'rem', 'em', '%', 'vh', 'vw', 'ch', 'pt', 's', 'ms', ''];
const LENGTH_KEYWORDS = ['none', 'normal', 'auto'];

function LengthExpressionEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const expression = parseLengthExpression(value);
  const mode = expression.kind === 'raw' ? 'raw' : expression.kind;
  const setMode = (nextMode: string) => {
    if (nextMode === 'number-unit') onChange('0px');
    else if (nextMode === 'var') onChange('var(--shell-spacing)');
    else if (nextMode === 'calc-var-multiplier') onChange('calc(var(--shell-spacing) * 1)');
    else if (nextMode === 'keyword') onChange('none');
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={mode} onValueChange={(next) => next && setMode(next)}>
        <SelectTrigger className="w-36" aria-label="Value shape">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="number-unit">Length</SelectItem>
          <SelectItem value="var">Variable</SelectItem>
          <SelectItem value="calc-var-multiplier">Variable × n</SelectItem>
          <SelectItem value="keyword">Keyword</SelectItem>
          {mode === 'raw' ? <SelectItem value="raw">Custom</SelectItem> : null}
        </SelectContent>
      </Select>
      {expression.kind === 'number-unit' ? (
        <>
          <NumericInput
            value={expression.amount}
            className="w-24 font-mono text-xs"
            aria-label="Amount"
            onChange={(value) =>
              onChange(
                serializeLengthExpression({
                  ...expression,
                  amount: value,
                }),
              )
            }
          />
          <Select
            value={expression.unit}
            onValueChange={(unit) =>
              unit !== null &&
              onChange(serializeLengthExpression({ ...expression, unit: unit ?? '' }))
            }
          >
            <SelectTrigger className="w-20" aria-label="Unit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LENGTH_UNITS.map((unit) => (
                <SelectItem key={unit || 'unitless'} value={unit}>
                  {unit || '(none)'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      ) : expression.kind === 'var' || expression.kind === 'calc-var-multiplier' ? (
        <>
          <Select
            value={expression.name}
            onValueChange={(name) =>
              name && onChange(serializeLengthExpression({ ...expression, name }))
            }
          >
            <SelectTrigger className="w-56 font-mono text-xs" aria-label="Referenced variable">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {THEME_VARIABLES.map((variable) => (
                <SelectItem key={variable.name} value={variable.name}>
                  {variable.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {expression.kind === 'calc-var-multiplier' ? (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              ×
              <NumericInput
                value={expression.multiplier}
                className="w-20 font-mono text-xs"
                aria-label="Multiplier"
                onChange={(value) =>
                  onChange(
                    serializeLengthExpression({
                      ...expression,
                      multiplier: value,
                    }),
                  )
                }
              />
            </div>
          ) : expression.fallback ? (
            <span className="font-mono text-xs text-muted-foreground">
              fallback {expression.fallback}
            </span>
          ) : null}
        </>
      ) : expression.kind === 'keyword' ? (
        <EnumEditor options={LENGTH_KEYWORDS} value={expression.keyword} onChange={onChange} />
      ) : (
        <span className="font-mono text-xs text-muted-foreground">{value}</span>
      )}
    </div>
  );
}
