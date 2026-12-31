import { PCB_THEMES, type PcbTheme } from './pcb-themes';

export function themeById(id: string): PcbTheme {
  return PCB_THEMES.find((theme) => theme.id === id) ?? PCB_THEMES[0]!;
}
