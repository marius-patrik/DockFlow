export function mediaSessionMetadata(input: {
  title: string;
  artist?: string | null | undefined;
  album?: string | null | undefined;
  artworkUrl?: string | null | undefined;
}): { title: string; artist: string; album: string; artwork: Array<{ src: string }> } {
  return {
    title: input.title.slice(0, 300) || 'Dockflow Video',
    artist: (input.artist ?? '').slice(0, 200),
    album: (input.album ?? 'Dockflow Video').slice(0, 200),
    artwork: input.artworkUrl ? [{ src: input.artworkUrl }] : [],
  };
}
