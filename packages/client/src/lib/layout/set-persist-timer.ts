export let persistTimer: ReturnType<typeof setTimeout> | null = null;

export function setPersistTimer(next: ReturnType<typeof setTimeout> | null) {
  persistTimer = next;
}
