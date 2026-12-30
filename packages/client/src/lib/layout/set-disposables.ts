export let disposables: Array<{ dispose: () => void }> = [];

export function setDisposables(next: Array<{ dispose: () => void }>) {
  disposables = next;
}
