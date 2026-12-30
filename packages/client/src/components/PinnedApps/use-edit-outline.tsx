import { useAppStore } from '@/store/app-store';

export function useEditOutline() {
  const editMode = useAppStore((state) => state.shellEditMode);
  return editMode
    ? 'outline-(length:--border-width) outline-dashed outline-offset-1 outline-muted-foreground/40'
    : '';
}
