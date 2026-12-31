/** True while applying a layout programmatically, to avoid save loops. */
export let applying = false;

export function setApplying(next: boolean) {
  applying = next;
}
