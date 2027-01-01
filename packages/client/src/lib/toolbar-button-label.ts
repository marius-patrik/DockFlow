/**
 * Whether a global-toolbar button renders its text label, and therefore
 * must be sized to the label instead of as a fixed icon button.
 *
 * Labels show when the user picked `general.toolbarLabels:
 * icons-labels`, and also for icon-less actions in icons mode (the
 * label is the only visible affordance). Sizing such a button as
 * icon-only squeezes a `whitespace-nowrap` label into a fixed square
 * and it overlaps neighbouring actions — the vector tool actions
 * (48 icon-less tools) rendered exactly that way. The hidden
 * measuring row uses the same decision, so overflow partitioning
 * measures the real label width.
 */
export function toolbarButtonShowsLabel(showLabel: boolean, hasIcon: boolean): boolean {
  return showLabel || !hasIcon;
}
