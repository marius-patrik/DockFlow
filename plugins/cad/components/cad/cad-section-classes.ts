/**
 * Shared layout classes for CAD sidebar sections (Solid panel:
 * Fillet & chamfer, Hole & thread). One definition so every section
 * spaces, labels and sizes its controls identically: spacing and
 * label size come from the registered inspector variables
 * (--inspector-section-gap / --inspector-row-gap /
 * --inspector-label-font-size), control chrome (height, radius,
 * border, surface) belongs to the wrapper components
 * (ChoiceSelect / NumericInput / Button / Checkbox), and every box
 * is min-w-0 so long labels and option text degrade inside the
 * narrow sidebar instead of clipping or pushing the grid wider
 * than the panel.
 */
export const cadSectionClass = 'flex min-w-0 flex-col gap-(--inspector-section-gap)';

export const cadSectionTitleClass =
  'min-w-0 break-words text-(length:--inspector-label-font-size) font-medium text-muted-foreground';

export const cadSectionHintClass =
  'min-w-0 break-words text-(length:--inspector-label-font-size) text-muted-foreground';

export const cadFieldGridClass =
  'grid grid-cols-[repeat(2,minmax(0,1fr))] gap-(--inspector-row-gap)';

/** Label over control; the caption flexes so controls bottom-align
 * across a grid row even when one caption wraps to two lines. */
export const cadFieldClass =
  'flex min-w-0 flex-col gap-[calc(var(--inspector-row-gap)/2)] text-(length:--inspector-label-font-size) text-muted-foreground';

export const cadFieldCaptionClass = 'min-w-0 flex-1 break-words';

/** Callers only size the select; the wrapper owns height/radius. */
export const cadSelectClass = 'w-full min-w-0';

export const cadCheckboxRowClass =
  'flex min-w-0 flex-wrap gap-x-[calc(var(--inspector-row-gap)*2)] gap-y-(--inspector-row-gap) text-(length:--inspector-label-font-size)';

export const cadCheckboxLabelClass =
  'flex min-w-0 items-center gap-[calc(var(--inspector-row-gap)/2)]';

/** Checked fill/border follow the accent colour variable. */
export const cadCheckboxClass =
  'data-checked:border-(--dockflow-accent) data-checked:bg-(--dockflow-accent)';

export const cadReadoutClass =
  'min-w-0 break-words text-(length:--inspector-label-font-size) tabular-nums text-muted-foreground';

export const cadActionRowClass = 'flex min-w-0 flex-wrap gap-(--inspector-row-gap)';

/**
 * Action buttons share the fields' radius token, not the generic
 * button radius: in one inspector row a select, a numeric field and
 * a button must read as one control set even when a profile pins
 * --button-radius and --input-radius apart.
 */
export const cadActionButtonClass = 'min-w-0 flex-1 rounded-(--input-radius)';

/** Primary action follows the accent colour variable, like the
 * checked checkbox, instead of the static primary surface. */
export const cadPrimaryActionButtonClass =
  'min-w-0 flex-1 rounded-(--input-radius) bg-(--dockflow-accent) text-primary-foreground hover:bg-(--dockflow-accent-hover)';
