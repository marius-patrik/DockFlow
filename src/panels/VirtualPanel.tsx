import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

const ROW_COUNT = 10_000;
const rows = Array.from({ length: ROW_COUNT }, (_, index) => ({
  id: index,
  name: `Row ${index + 1}`,
  detail: `Virtualised item #${index + 1} — only visible rows are in the DOM`,
}));

export function VirtualPanel() {
  const { t } = useTranslation();
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 44,
    overscan: 8,
  });

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <p className="border-b border-border px-4 py-3 text-sm text-muted-foreground">
        {t('rows', { count: ROW_COUNT.toLocaleString() })}
      </p>
      <div ref={parentRef} className="min-h-0 flex-1 overflow-auto">
        <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const row = rows[item.index];
            return (
              <div
                key={item.key}
                className="absolute left-0 top-0 flex w-full items-center justify-between border-b border-border/60 px-4 text-sm"
                style={{ height: item.size, transform: `translateY(${item.start}px)` }}
              >
                <span className="font-medium">{row.name}</span>
                <span className="truncate pl-4 text-muted-foreground">{row.detail}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
