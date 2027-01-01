/** Divider between dock groups (general.pinnedDockSeparator placement). */
export function DockSeparator({ horizontal }: { horizontal: boolean }) {
  return (
    <div
      aria-hidden="true"
      data-dock-separator=""
      className="shrink-0 self-center bg-(--dock-border)"
      style={horizontal ? { width: 1, height: '60%' } : { height: 1, width: '60%' }}
    />
  );
}
