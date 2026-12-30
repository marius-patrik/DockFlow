import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import {
  applyDiagramStylePreset,
  DIAGRAM_STYLE_PRESETS,
  templatePreviewGeometry,
  VISUAL_TEMPLATES,
  type VisualModel,
} from '@dockflow/plugin-diagram/functions/diagram-model';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { presetLabelKey } from './preset-label-key';

/** Preview stroke in SVG user units (scales with the viewBox, like
 * the node geometry it outlines — not an icon/CSS stroke token). */
const PREVIEW_STROKE_WIDTH = 3;

/** Mini preview of a template's real layout, coloured by the chosen
 * style preset (theme tokens when the preset is the theme itself). */
function TemplatePreview({ model, presetId }: { model: VisualModel; presetId: string }) {
  const { t } = useTranslation();
  const styled = useMemo(() => applyDiagramStylePreset(model, presetId), [model, presetId]);
  const geometry = useMemo(() => templatePreviewGeometry(styled), [styled]);
  const colours = new Map(styled.nodes.map((node) => [node.id, node]));
  const edgeStroke = styled.edges[0]?.stroke ?? 'var(--muted-foreground)';
  if (geometry.nodes.length === 0) {
    return (
      <div className="flex h-28 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
        {t('diagramPanel.blankCanvas')}
      </div>
    );
  }
  return (
    <svg
      viewBox={geometry.viewBox}
      className="h-28 w-full rounded-md bg-muted/30"
      role="img"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      {geometry.edges.map((edge) => (
        <line
          key={edge.id}
          x1={edge.x1}
          y1={edge.y1}
          x2={edge.x2}
          y2={edge.y2}
          stroke={edgeStroke}
          strokeWidth={PREVIEW_STROKE_WIDTH}
        />
      ))}
      {geometry.nodes.map((node) => {
        const colour = colours.get(node.id);
        const fill = colour?.fill ?? 'var(--card)';
        const stroke = colour?.stroke ?? 'var(--border)';
        const text = colour?.textColor ?? 'var(--foreground)';
        const label = node.label.split('\n')[0] ?? node.label;
        return (
          <g key={node.id}>
            {node.shape === 'diamond' ? (
              <polygon
                points={`${node.x + node.width / 2},${node.y} ${node.x + node.width},${node.y + node.height / 2} ${node.x + node.width / 2},${node.y + node.height} ${node.x},${node.y + node.height / 2}`}
                fill={fill}
                stroke={stroke}
                strokeWidth={PREVIEW_STROKE_WIDTH}
              />
            ) : node.shape === 'circle' || node.shape === 'database' ? (
              <ellipse
                cx={node.x + node.width / 2}
                cy={node.y + node.height / 2}
                rx={node.width / 2}
                ry={node.height / 2}
                fill={fill}
                stroke={stroke}
                strokeWidth={PREVIEW_STROKE_WIDTH}
              />
            ) : (
              <rect
                x={node.x}
                y={node.y}
                width={node.width}
                height={node.height}
                rx={node.shape === 'stadium' || node.shape === 'rounded' ? node.height / 2 : 10}
                fill={fill}
                stroke={stroke}
                strokeWidth={PREVIEW_STROKE_WIDTH}
                strokeDasharray={node.shape === 'group' ? '10 8' : undefined}
              />
            )}
            {node.shape === 'group' ? (
              <text x={node.x + 14} y={node.y + 30} fontSize={24} fill={text}>
                {label}
              </text>
            ) : (
              <text
                x={node.x + node.width / 2}
                y={node.y + node.height / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={26}
                fill={text}
                textLength={label.length * 15 > node.width - 16 ? node.width - 16 : undefined}
                lengthAdjust="spacingAndGlyphs"
              >
                {label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export interface DiagramTemplateGalleryProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `diagram.stylePreset` setting: the preset new diagrams start with. */
  defaultPreset: string;
  onCreate: (name: string, model: VisualModel, presetId: string) => void;
}

/** Template gallery with real layout previews and style presets. */
export function DiagramTemplateGallery({
  open,
  onOpenChange,
  defaultPreset,
  onCreate,
}: DiagramTemplateGalleryProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [presetId, setPresetId] = useState(defaultPreset);
  useEffect(() => {
    if (open) {
      setPresetId(defaultPreset);
      setQuery('');
    }
  }, [open, defaultPreset]);
  const templates = VISUAL_TEMPLATES.filter((template) =>
    template.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('diagramPanel.templateGallery')}</DialogTitle>
          <DialogDescription>{t('diagramPanel.templateGalleryHint')}</DialogDescription>
        </DialogHeader>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('diagramPanel.searchTemplates')}
          aria-label={t('diagramPanel.searchTemplates')}
        />
        <fieldset className="flex flex-wrap items-center gap-1.5">
          <legend className="sr-only">{t('diagramPanel.stylePreset')}</legend>
          <span className="text-xs text-muted-foreground">{t('diagramPanel.stylePreset')}</span>
          {DIAGRAM_STYLE_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              size="sm"
              variant={preset.id === presetId ? 'default' : 'outline'}
              aria-pressed={preset.id === presetId}
              onClick={() => setPresetId(preset.id)}
            >
              {t(presetLabelKey(preset.id))}
            </Button>
          ))}
        </fieldset>
        {templates.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('diagramPanel.noTemplatesMatch')}</p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
            {templates.map((template) => (
              <Button
                key={template.name}
                variant="plain"
                size="none"
                className="min-w-0 shrink flex-col items-stretch gap-2 whitespace-normal rounded-lg border border-border p-3 text-start hover:bg-accent"
                onClick={() => {
                  onCreate(template.name, template.model, presetId);
                  onOpenChange(false);
                }}
              >
                <TemplatePreview model={template.model} presetId={presetId} />
                <span className="text-sm font-medium">{template.name}</span>
                <span className="text-xs text-muted-foreground">
                  {t('diagramPanel.nodesEdges', {
                    nodes: template.model.nodes.length,
                    edges: template.model.edges.length,
                    direction: template.model.direction,
                  })}
                </span>
                <span className="text-xs text-primary">{t('diagramPanel.useTemplate')}</span>
              </Button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
