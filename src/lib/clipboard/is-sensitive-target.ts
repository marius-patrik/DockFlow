export function isSensitiveTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element?.closest) return false;
  return Boolean(element.closest('input[type="password"], [data-clipboard-sensitive]'));
}
