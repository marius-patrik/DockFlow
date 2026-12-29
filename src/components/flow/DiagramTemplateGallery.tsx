import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { diagramTemplatePreview, generateMermaid, VISUAL_TEMPLATES } from '@/lib/diagram-model';
import { MERMAID_TEMPLATES } from '@/lib/mermaid-lang';
import { BLANK_DIAGRAM_CODE } from './diagram-storage';

/** Template gallery: every visual template previewed from its real
 * model geometry, code templates previewed as their source, blank
 * first. Picking a card creates that diagram. */
export function DiagramTemplateGallery({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (name: string, code: string, visual: boolean) => void;
}) {
  const { t } = useTranslation();
  const pick = (name: string, code: string, visual: boolean) => {
    onCreate(name, code, visual);
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('diagramUx.templateGallery')}</DialogTitle>
          <DialogDescription>{t('diagramUx.templateGalleryHint')}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
          <Button
            variant="plain"
            size="none"
            className="min-w-0 shrink flex-col items-stretch! justify-start! gap-2 whitespace-normal rounded-(--button-radius) border border-border p-3 text-left hover:bg-accent"
            onClick={() => pick(t('diagramUx.blankFlowchart'), BLANK_DIAGRAM_CODE, true)}
          >
            <span className="flex h-28 items-center justify-center rounded-(--button-radius) border border-dashed border-border text-muted-foreground">
              +
            </span>
            <span className="font-medium">{t('diagramUx.blankFlowchart')}</span>
            <span className="text-xs text-muted-foreground">
              {t('diagramUx.blankFlowchartHint')}
            </span>
          </Button>
          {VISUAL_TEMPLATES.filter((template) => template.model.nodes.length > 0).map(
            (template) => {
              const preview = diagramTemplatePreview(template.model);
              return (
                <Button
                  key={template.name}
                  variant="plain"
                  size="none"
                  className="min-w-0 shrink flex-col items-stretch! justify-start! gap-2 whitespace-normal rounded-(--button-radius) border border-border p-3 text-left hover:bg-accent"
                  onClick={() => pick(template.name, generateMermaid(template.model), true)}
                >
                  <svg
                    viewBox={preview.viewBox}
                    className="size-auto h-28 w-full shrink-0 rounded-(--button-radius) bg-muted/40"
                    role="img"
                    aria-label={template.name}
                  >
                    {preview.lines.map((line) => (
                      <line
                        key={`${line.x1},${line.y1}-${line.x2},${line.y2}`}
                        x1={line.x1}
                        y1={line.y1}
                        x2={line.x2}
                        y2={line.y2}
                        stroke="var(--muted-foreground)"
                        strokeWidth={3}
                      />
                    ))}
                    {preview.shapes.map((shape) =>
                      shape.kind === 'ellipse' ? (
                        <ellipse
                          key={shape.id}
                          cx={shape.x + shape.width / 2}
                          cy={shape.y + shape.height / 2}
                          rx={shape.width / 2}
                          ry={shape.height / 2}
                          fill="var(--card)"
                          stroke="var(--muted-foreground)"
                          strokeWidth={3}
                        />
                      ) : shape.kind === 'diamond' ? (
                        <polygon
                          key={shape.id}
                          points={`${shape.x + shape.width / 2},${shape.y} ${shape.x + shape.width},${shape.y + shape.height / 2} ${shape.x + shape.width / 2},${shape.y + shape.height} ${shape.x},${shape.y + shape.height / 2}`}
                          fill="var(--card)"
                          stroke="var(--muted-foreground)"
                          strokeWidth={3}
                        />
                      ) : (
                        <rect
                          key={shape.id}
                          x={shape.x}
                          y={shape.y}
                          width={shape.width}
                          height={shape.height}
                          rx={10}
                          fill={shape.group ? 'transparent' : 'var(--card)'}
                          stroke="var(--muted-foreground)"
                          strokeWidth={3}
                          strokeDasharray={shape.group ? '10 8' : undefined}
                        />
                      ),
                    )}
                    {preview.shapes
                      .filter((shape) => !shape.group)
                      .map((shape) => (
                        <text
                          key={`label-${shape.id}`}
                          x={shape.x + shape.width / 2}
                          y={shape.y + shape.height / 2}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize={30}
                          fill="var(--foreground)"
                        >
                          {shape.label.length > 16 ? `${shape.label.slice(0, 15)}…` : shape.label}
                        </text>
                      ))}
                  </svg>
                  <span className="font-medium">{template.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {t('diagramUx.visualTemplate', {
                      nodes: template.model.nodes.length,
                      edges: template.model.edges.length,
                      direction: template.model.direction,
                    })}
                  </span>
                </Button>
              );
            },
          )}
          {MERMAID_TEMPLATES.map((template) => (
            <Button
              key={template.name}
              variant="plain"
              size="none"
              className="min-w-0 shrink flex-col items-stretch! justify-start! gap-2 whitespace-normal rounded-(--button-radius) border border-border p-3 text-left hover:bg-accent"
              onClick={() => pick(template.name, template.code, false)}
            >
              <span className="block h-28 overflow-hidden rounded-(--button-radius) bg-muted/40 p-2 font-mono text-xs leading-snug whitespace-pre text-muted-foreground">
                {template.code.split('\n').slice(0, 7).join('\n')}
              </span>
              <span className="font-medium">{template.name}</span>
              <span className="text-xs text-muted-foreground">{t('diagramUx.codeTemplate')}</span>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
