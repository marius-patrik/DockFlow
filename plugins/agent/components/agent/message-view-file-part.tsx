import { File as FileIcon } from 'lucide-react';
import { asString } from './message-view-as-string';

export function FilePart({ part }: { part: Record<string, unknown> }) {
  const mediaType = asString(part.mediaType) ?? '';
  const url = asString(part.url);
  const filename = asString(part.filename) ?? 'attachment';
  if (mediaType.startsWith('image/') && url) {
    return (
      <img
        src={url}
        alt={filename}
        className="aspect-[4/3] max-h-80 w-full max-w-xl rounded-md border border-border object-contain"
      />
    );
  }
  const chip = (
    <>
      <FileIcon className="size-3.5 shrink-0" />
      <span className="max-w-56 truncate">{filename}</span>
      {part.truncated ? <span className="text-muted-foreground">(stored on server)</span> : null}
    </>
  );
  const className =
    'inline-flex w-fit items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2 py-1 text-xs';
  return url ? (
    <a href={url} download={filename} className={`${className} hover:bg-muted`}>
      {chip}
    </a>
  ) : (
    <span className={className}>{chip}</span>
  );
}
