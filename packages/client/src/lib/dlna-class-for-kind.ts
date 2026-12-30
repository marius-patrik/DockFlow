// ------------------------------------------------------- DLNA media server ----

export function dlnaClassForKind(kind: string): string {
  if (kind === 'show') return 'object.item.videoItem.videoBroadcast';
  return 'object.item.videoItem.movie';
}
