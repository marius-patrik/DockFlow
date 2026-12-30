export interface ServiceWorkerStatus {
  ok: boolean;
  loadError: { script: string; name: string; message: string } | null;
}
