/**
 * Binary file sources on the selected SSH host (slice 4): Document,
 * Music and Video read/write files that live on the remote, under the
 * same root-relative paths and .env/internal/symlink guards as
 * Explorer (remote-workspace). Bytes stream over system OpenSSH
 * (`cat`), never through the 4 MB-capped text transport. Large media
 * is materialised once into a local cache keyed by host+path+size+
 * mtime so ffmpeg/ffprobe and Range serving keep seekable local files;
 * a changed remote file re-fetches under a new key.
 */

export interface RemoteStat {
  rel: string;
  size: number;
  mtimeMs: number;
  isDirectory: boolean;
}
