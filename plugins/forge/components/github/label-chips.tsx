import { Badge } from '@dockflow/lib/components/ui/badge';

export function LabelChips({ labels }: { labels: Array<{ name: string; color: string }> }) {
  if (!labels.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {labels.map((label) => (
        <Badge
          key={label.name}
          variant="outline"
          className="px-1.5 text-mini"
          style={{ borderColor: `#${label.color}`, color: `#${label.color}` }}
        >
          {label.name}
        </Badge>
      ))}
    </span>
  );
}
