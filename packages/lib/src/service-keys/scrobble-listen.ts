/** One finished listen, as recorded in music history. */
export interface ScrobbleListen {
  title: string;
  artist: string;
  album: string;
  /** Unix seconds when the track started/finished playing. */
  timestampSec: number;
}
