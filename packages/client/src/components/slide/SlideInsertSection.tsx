import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { buildPhotoAlbumDeck } from '@/lib/build-photo-album-deck';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { clipRect } from '@/lib/clip-rect';
import { makeEmbeddedSheetShape } from '@/lib/make-embedded-sheet-shape';
import { makeIconPicture } from '@/lib/make-icon-picture';
import { makeInsertTable } from '@/lib/make-insert-table';
import { makePicturePlaceholder } from '@/lib/make-picture-placeholder';
import { makePictureShape } from '@/lib/make-picture-shape';
import { replacePicture } from '@/lib/replace-picture';
import { searchStockImages } from '@/lib/search-stock-images';
import {
  ICON_PICTURES,
  ONLINE_PICTURE_PROVIDERS,
  type PhotoAlbumImage,
  STOCK_CATEGORIES,
  TABLE_GRID_COLS,
  TABLE_GRID_ROWS,
} from '@/lib/slide-insert';
import type { SlideDeck, SlideShape } from '@/lib/slide-model';
import { useTRPC } from '@/lib/trpc';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 w-full items-center justify-start gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-start text-xs font-medium whitespace-normal transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export interface DrawTableState {
  active: boolean;
  eraser: boolean;
  rect: { x: number; y: number; w: number; h: number } | null;
  colDividers: number[];
  rowDividers: number[];
}

export const IDLE_DRAW_TABLE: DrawTableState = {
  active: false,
  eraser: false,
  rect: null,
  colDividers: [],
  rowDividers: [],
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function naturalSize(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 600 });
    img.onerror = () => resolve({ w: 800, h: 600 });
    img.src = dataUrl;
  });
}

export interface SlideInsertSectionProps {
  deck: SlideDeck;
  selected: SlideShape | null;
  onNewSlide: () => void;
  onInsertShape: (shape: SlideShape) => void;
  onShape: (id: string, patch: Partial<SlideShape>) => void;
  onReplaceDeck: (deck: SlideDeck) => void;
  drawTable: DrawTableState;
  onDrawTable: (state: DrawTableState) => void;
  onFinishDrawTable: () => void;
}

export function SlideInsertSection(props: SlideInsertSectionProps) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { deck, selected } = props;
  const [gridHover, setGridHover] = useState({ rows: 0, cols: 0 });
  const [dialogRows, setDialogRows] = useState(5);
  const [dialogCols, setDialogCols] = useState(4);
  const [stockQuery, setStockQuery] = useState('');
  const [stockCategory, setStockCategory] = useState('All');
  const [onlineQuery, setOnlineQuery] = useState('');
  const [onlineSubmitted, setOnlineSubmitted] = useState('');
  const [albumImages, setAlbumImages] = useState<Array<PhotoAlbumImage & { id: string }>>([]);
  const [albumPerSlide, setAlbumPerSlide] = useState<1 | 2 | 4>(1);
  const [albumFrame, setAlbumFrame] = useState<'rect' | 'rounded' | 'oval'>('rounded');
  const [albumCaptions, setAlbumCaptions] = useState(true);
  const [clipFrame, setClipFrame] = useState<string | null>(null);
  const [clipDrag, setClipDrag] = useState<{ x0: number; y0: number } | null>(null);
  const [status, setStatus] = useState('');
  const pictureRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const albumRef = useRef<HTMLInputElement>(null);

  const online = useQuery({
    ...trpc.presentations.onlinePictures.queryOptions({ query: onlineSubmitted || 'nature' }),
    enabled: onlineSubmitted.length > 0,
  });

  const insertPictures = async (files: FileList | null) => {
    if (!files?.length) return;
    const images = [...files].filter((f) => f.type.startsWith('image/'));
    for (const [index, file] of images.entries()) {
      const dataUrl = await readFileAsDataUrl(file);
      const natural = await naturalSize(dataUrl);
      props.onInsertShape(makePictureShape(dataUrl, file.name, natural, deck, index));
    }
    setStatus(`${images.length} picture(s) inserted`);
  };

  const captureScreenshot = async (clip: boolean) => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      await new Promise((resolve) => setTimeout(resolve, 350));
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      canvas.getContext('2d')?.drawImage(video, 0, 0);
      for (const track of stream.getTracks()) track.stop();
      const dataUrl = canvas.toDataURL('image/png');
      if (clip) {
        setClipFrame(dataUrl);
        setStatus('Drag over the capture to clip a region');
      } else {
        props.onInsertShape(
          makePictureShape(dataUrl, 'Screenshot', { w: canvas.width, h: canvas.height }, deck),
        );
      }
    } catch {
      setStatus('Screenshot cancelled or unavailable in this browser');
    }
  };

  const finishClip = async (x1: number, y1: number) => {
    if (!clipFrame || !clipDrag) return;
    const natural = await naturalSize(clipFrame);
    const rect = clipRect(
      { w: natural.w, h: natural.h },
      { x0: clipDrag.x0, y0: clipDrag.y0, x1, y1 },
    );
    const img = new Image();
    img.src = clipFrame;
    await img.decode().catch((error) => {
      ignoreCaughtError(
        'decode slide clipping image',
        error,
        'drawing proceeds without the decode hint',
      );
      return undefined;
    });
    const canvas = document.createElement('canvas');
    canvas.width = rect.w;
    canvas.height = rect.h;
    canvas.getContext('2d')?.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
    props.onInsertShape(
      makePictureShape(canvas.toDataURL('image/png'), 'Screen clipping', rect, deck),
    );
    setClipFrame(null);
    setClipDrag(null);
  };

  const stock = searchStockImages(stockQuery, stockCategory);

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.insert', { defaultValue: 'Insert' })}</h3>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={props.onNewSlide}
      >
        {t('slide.newSlide', { defaultValue: 'New Slide (Ctrl+M)' })}
      </Button>

      <h4 className="mt-1 font-medium">{t('slide.table', { defaultValue: 'Table' })}</h4>
      <div
        className="grid w-fit gap-0.5"
        style={{ gridTemplateColumns: `repeat(${TABLE_GRID_COLS}, 14px)` }}
      >
        {Array.from({ length: TABLE_GRID_ROWS * TABLE_GRID_COLS }, (_, i) => {
          const row = Math.floor(i / TABLE_GRID_COLS) + 1;
          const col = (i % TABLE_GRID_COLS) + 1;
          const active = row <= gridHover.rows && col <= gridHover.cols;
          return (
            <Button
              variant="default"
              size="default"
              key={`${row}x${col}`}
              type="button"
              aria-label={`${col} × ${row} table`}
              className={`h-3.5 w-3.5 border ${active ? 'bg-primary' : 'bg-transparent'}`}
              onMouseEnter={() => setGridHover({ rows: row, cols: col })}
              onMouseLeave={() => setGridHover({ rows: 0, cols: 0 })}
              onFocus={() => setGridHover({ rows: row, cols: col })}
              onBlur={() => setGridHover({ rows: 0, cols: 0 })}
              onClick={() => props.onInsertShape(makeInsertTable(row, col, deck))}
            />
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        {gridHover.cols > 0
          ? `${gridHover.cols} × ${gridHover.rows} table`
          : t('slide.tableGridHint', { defaultValue: 'Hover to size, click to insert' })}
      </p>
      <div className="flex items-end gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Columns</span>
          <NumericInput
            min={1}
            max={20}
            step={1}
            className={inputClass}
            aria-label="Columns"
            value={dialogCols}
            onChange={setDialogCols}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Rows</span>
          <NumericInput
            min={1}
            max={50}
            step={1}
            className={inputClass}
            aria-label="Rows"
            value={dialogRows}
            onChange={setDialogRows}
          />
        </div>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onInsertShape(makeInsertTable(dialogRows, dialogCols, deck))}
        >
          {t('slide.insertTable', { defaultValue: 'Insert Table…' })}
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() =>
            props.onDrawTable(
              props.drawTable.active ? IDLE_DRAW_TABLE : { ...IDLE_DRAW_TABLE, active: true },
            )
          }
        >
          {props.drawTable.active ? 'Cancel Draw Table' : 'Draw Table'}
        </Button>
        {props.drawTable.active && (
          <>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() =>
                props.onDrawTable({ ...props.drawTable, eraser: !props.drawTable.eraser })
              }
            >
              {props.drawTable.eraser ? 'Eraser on' : 'Eraser'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={props.onFinishDrawTable}
            >
              Finish table
            </Button>
          </>
        )}
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onInsertShape(makeEmbeddedSheetShape(deck))}
        >
          {t('slide.embeddedSheet', { defaultValue: 'Excel spreadsheet' })}
        </Button>
      </div>
      {props.drawTable.active && (
        <p className="text-xs text-muted-foreground">
          Drag on the slide for the outer border, then click inside: near a vertical line adds a
          column divider, near a horizontal line a row divider. Eraser removes the nearest.
        </p>
      )}

      <h4 className="mt-1 font-medium">{t('slide.pictures', { defaultValue: 'Pictures' })}</h4>
      <input
        ref={pictureRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => void insertPictures(e.target.files)}
      />
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => pictureRef.current?.click()}
        >
          {t('slide.picturesFromDevice', { defaultValue: 'Pictures from device…' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onInsertShape(makePicturePlaceholder(deck))}
        >
          {t('slide.picturePlaceholder', { defaultValue: 'Picture placeholder' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => void captureScreenshot(false)}
        >
          Screenshot
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => void captureScreenshot(true)}
        >
          Screen clipping
        </Button>
      </div>
      {clipFrame && (
        <img
          src={clipFrame}
          alt="Captured screen — drag to clip"
          className="w-full cursor-crosshair border"
          draggable={false}
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setClipDrag({ x0: (e.clientX - r.left) / r.width, y0: (e.clientY - r.top) / r.height });
          }}
          onPointerUp={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            fireAndForget(
              'finish slide screen clipping',
              finishClip((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height),
            );
          }}
        />
      )}
      {selected?.kind === 'image' && (
        <>
          <input
            ref={replaceRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              fireAndForget(
                'replace slide picture from file',
                readFileAsDataUrl(file).then((dataUrl) => {
                  const next = replacePicture(selected, dataUrl, file.name);
                  props.onShape(selected.id, {
                    imageDataUrl: next.imageDataUrl,
                    picturePlaceholder: false,
                    name: next.name,
                    altText: next.altText,
                  });
                }),
              );
            }}
          />
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() => replaceRef.current?.click()}
          >
            {t('slide.replacePicture', { defaultValue: 'Replace picture…' })}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['cropLeftPct', 'Crop left %'],
                ['cropRightPct', 'Crop right %'],
                ['cropTopPct', 'Crop top %'],
                ['cropBottomPct', 'Crop bottom %'],
                ['imageBrightness', 'Brightness'],
                ['imageContrast', 'Contrast'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{label}</span>
                <input
                  type="range"
                  min={key.startsWith('crop') ? 0 : -100}
                  max={key.startsWith('crop') ? 90 : 100}
                  value={selected[key]}
                  onChange={(e) => props.onShape(selected.id, { [key]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={selected.imageGrayscale}
              onChange={(e) => props.onShape(selected.id, { imageGrayscale: e.target.checked })}
            />
            Black &amp; white
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Frame shape</span>
            <select
              className={inputClass}
              value={selected.frameShape}
              onChange={(e) =>
                props.onShape(selected.id, {
                  frameShape: e.target.value as SlideShape['frameShape'],
                })
              }
            >
              <option value="rect">Rectangle</option>
              <option value="rounded">Rounded</option>
              <option value="oval">Oval</option>
            </select>
          </label>
        </>
      )}

      <h4 className="mt-1 font-medium">
        {t('slide.stockImages', { defaultValue: 'Stock images' })}
      </h4>
      <div className="flex gap-1">
        <input
          className={inputClass}
          placeholder={t('slide.searchStock', { defaultValue: 'Search stock…' })}
          aria-label={t('slide.searchStock', { defaultValue: 'Search stock…' })}
          value={stockQuery}
          onChange={(e) => setStockQuery(e.target.value)}
        />
        <select
          aria-label={t('a11y.stockCategory')}
          className={inputClass}
          value={stockCategory}
          onChange={(e) => setStockCategory(e.target.value)}
        >
          {STOCK_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {stock.map((img) => (
          <Tip key={img.id} content={`${img.title} (${img.category})`}>
            <Button
              variant="ghost"
              size="default"
              type="button"
              onClick={() =>
                props.onInsertShape(
                  makePictureShape(img.dataUrl, img.title, { w: 800, h: 500 }, deck),
                )
              }
            >
              <img
                src={img.dataUrl}
                alt={img.title}
                className="aspect-[8/5] w-full rounded border object-cover"
              />
            </Button>
          </Tip>
        ))}
      </div>

      <h4 className="mt-1 font-medium">
        {t('slide.onlinePictures', { defaultValue: 'Online pictures' })}
      </h4>
      <div className="flex gap-1">
        <input
          className={inputClass}
          placeholder="Creative Commons search…"
          aria-label="Creative Commons search"
          value={onlineQuery}
          onChange={(e) => setOnlineQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') setOnlineSubmitted(onlineQuery.trim());
          }}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => setOnlineSubmitted(onlineQuery.trim())}
        >
          Search
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {ONLINE_PICTURE_PROVIDERS.map((p) => `${p.label}: ${p.status}`).join(' · ')}
      </p>
      {online.isFetching && <p className="text-xs">Searching…</p>}
      {online.data && online.data.status !== 'ok' && (
        <p className="text-xs text-muted-foreground">Online search {online.data.status}</p>
      )}
      <div className="grid grid-cols-3 gap-1">
        {(online.data?.results ?? []).map((result) => (
          <Tip key={result.id} content={`${result.title} — ${result.creator} (${result.licence})`}>
            <Button
              variant="ghost"
              size="default"
              type="button"
              onClick={() =>
                props.onInsertShape(
                  makePictureShape(
                    result.thumbnail,
                    result.title,
                    { w: result.width, h: result.height },
                    deck,
                  ),
                )
              }
            >
              <img
                src={result.thumbnail}
                alt={result.title}
                className="w-full rounded border object-cover"
                style={{
                  aspectRatio:
                    result.width > 0 && result.height > 0
                      ? `${result.width} / ${result.height}`
                      : '8 / 5',
                }}
              />
            </Button>
          </Tip>
        ))}
      </div>

      <h4 className="mt-1 font-medium">{t('slide.icons', { defaultValue: 'Icons' })}</h4>
      <div className="flex flex-wrap gap-1">
        {ICON_PICTURES.map((icon) => (
          <Tip key={icon.id} content={icon.title}>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="rounded border p-1"
              onClick={() => {
                const shape = makeIconPicture(icon.id, deck);
                if (shape) props.onInsertShape(shape);
              }}
            >
              <img src={icon.dataUrl} alt={icon.title} className="h-6 w-6" />
            </Button>
          </Tip>
        ))}
      </div>

      <h4 className="mt-1 font-medium">{t('slide.photoAlbum', { defaultValue: 'Photo album' })}</h4>
      <input
        ref={albumRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])].filter((f) => f.type.startsWith('image/'));
          fireAndForget(
            'insert slide pictures from files',
            Promise.all(
              files.map(async (file) => ({
                id: crypto.randomUUID(),
                dataUrl: await readFileAsDataUrl(file),
                caption: file.name.replace(/\.[^.]+$/, ''),
                rotation: 0,
                brightness: 0,
                contrast: 0,
                grayscale: false,
              })),
            ).then(setAlbumImages),
          );
        }}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={() => albumRef.current?.click()}
      >
        Choose album photos…
      </Button>
      {albumImages.length > 0 && (
        <>
          <div className="flex flex-col gap-1">
            {albumImages.map((image, i) => (
              <div key={image.id} className="flex items-center gap-1">
                <img src={image.dataUrl} alt="" className="h-8 w-10 rounded border object-cover" />
                <input
                  aria-label="Image caption"
                  className={inputClass}
                  value={image.caption}
                  onChange={(e) =>
                    setAlbumImages((all) =>
                      all.map((img, j) => (j === i ? { ...img, caption: e.target.value } : img)),
                    )
                  }
                />
                <Tip content="Move up">
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label="Move up"
                    onClick={() =>
                      setAlbumImages((all) => {
                        if (i === 0) return all;
                        const next = [...all];
                        const currentItem = next[i];
                        const previousItem = next[i - 1];
                        if (currentItem === undefined || previousItem === undefined) return all;
                        next[i - 1] = currentItem;
                        next[i] = previousItem;
                        return next;
                      })
                    }
                  >
                    ↑
                  </Button>
                </Tip>
                <Tip content="Rotate">
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label="Rotate"
                    onClick={() =>
                      setAlbumImages((all) =>
                        all.map((img, j) =>
                          j === i ? { ...img, rotation: (img.rotation + 90) % 360 } : img,
                        ),
                      )
                    }
                  >
                    ⟳
                  </Button>
                </Tip>
                <Tip content="Remove image" consequence="The image leaves the album selection.">
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label="Remove image"
                    onClick={() => setAlbumImages((all) => all.filter((_, j) => j !== i))}
                  >
                    ✕
                  </Button>
                </Tip>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Images per slide"
              className={inputClass}
              value={albumPerSlide}
              onChange={(e) => setAlbumPerSlide(Number(e.target.value) as 1 | 2 | 4)}
            >
              <option value={1}>1 per slide</option>
              <option value={2}>2 per slide</option>
              <option value={4}>4 per slide</option>
            </select>
            <select
              aria-label="Album frame"
              className={inputClass}
              value={albumFrame}
              onChange={(e) => setAlbumFrame(e.target.value as typeof albumFrame)}
            >
              <option value="rect">Rectangle frame</option>
              <option value="rounded">Rounded frame</option>
              <option value="oval">Oval frame</option>
            </select>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={albumCaptions}
                onChange={(e) => setAlbumCaptions(e.target.checked)}
              />
              Captions
            </label>
          </div>
          <label className="flex items-center gap-2">
            Brightness
            <input
              type="range"
              min={-100}
              max={100}
              defaultValue={0}
              onChange={(e) =>
                setAlbumImages((all) =>
                  all.map((img) => ({ ...img, brightness: Number(e.target.value) })),
                )
              }
            />
          </label>
          <label className="flex items-center gap-2">
            Contrast
            <input
              type="range"
              min={-100}
              max={100}
              defaultValue={0}
              onChange={(e) =>
                setAlbumImages((all) =>
                  all.map((img) => ({ ...img, contrast: Number(e.target.value) })),
                )
              }
            />
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              onChange={(e) =>
                setAlbumImages((all) => all.map((img) => ({ ...img, grayscale: e.target.checked })))
              }
            />
            All black &amp; white
          </label>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() =>
              props.onReplaceDeck(
                buildPhotoAlbumDeck(albumImages, {
                  title: 'Photo album',
                  perSlide: albumPerSlide,
                  frameShape: albumFrame,
                  captions: albumCaptions,
                }),
              )
            }
          >
            Create photo album ({albumImages.length} photos)
          </Button>
        </>
      )}
      {status && <p className="text-xs text-muted-foreground">{status}</p>}
    </section>
  );
}
