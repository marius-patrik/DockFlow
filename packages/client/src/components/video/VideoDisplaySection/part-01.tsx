export interface VideoAdjustmentsState {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  hue: number;
}

export const selectClass =
  'h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs';

export const labelClass = 'flex items-center justify-between gap-2 text-xs text-muted-foreground';
