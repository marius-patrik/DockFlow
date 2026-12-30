import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { applyTransformSpec } from '../functions/illustrator/apply-transform-spec';
import { arrowAdjustShape } from '../functions/illustrator/arrow-adjust-shape';
import { copyNodes } from '../functions/illustrator/copy-nodes';
import { cutNodes } from '../functions/illustrator/cut-nodes';
import { deleteAnchors } from '../functions/illustrator/delete-anchors';
import { deleteNodes } from '../functions/illustrator/delete-nodes';
import { deleteSegment } from '../functions/illustrator/delete-segment';
import { groupNodes } from '../functions/illustrator/group-nodes';
import { makeClippingMask } from '../functions/illustrator/make-clipping-mask';
import { defaultAppearance } from '../functions/illustrator/model';
import { moveAnchors } from '../functions/illustrator/move-anchors';
import { nudgeDistance } from '../functions/illustrator/nudge-distance';
import { paintBaseColor } from '../functions/illustrator/paint-base-color';
import { pasteClipboard } from '../functions/illustrator/paste-clipboard';
import { proxyPaint } from '../functions/illustrator/proxy-paint';
import { resolveVectorToolTip } from '../functions/illustrator/resolve-vector-tool-tip';
import { selectAll } from '../functions/illustrator/select-all';
import { setProxyPaint } from '../functions/illustrator/set-proxy-paint';
import { touchWorkspaceMetrics } from '../functions/illustrator/touch-workspace';
import { transformNode } from '../functions/illustrator/transform-node';
import { translateMatrix } from '../functions/illustrator/translate-matrix';
import { ungroupNode } from '../functions/illustrator/ungroup-node';
import { IllustratorCanvas } from './illustrator-canvas';
import { IllustratorSidebar } from './illustrator-sidebar';
import { TOOLS } from './illustrator-state';
import type { IllustratorCtx } from './illustrator-toolbar';
/** Panel root: keyboard shortcuts and the tool palette column.
 * Split from IllustratorPanel.tsx (ratchet god-file split). */
export function IllustratorView({ ctx }: { ctx: IllustratorCtx }) {
  const {
    doc,
    tool,
    setTool,
    selectedIds,
    anchorSelection,
    setAnchorSelection,
    selectedSegment,
    setSelectedSegment,
    setStatus,
    setSidebarTab,
    clipboard,
    setClipboard,
    lastTransform,
    isolation,
    penSession,
    curvatureSession,
    vectorPrefs,
    dragRef,
    commit,
    selected,
    selection,
    selectMany,
    applyAppearance,
    finishPen,
    finishCurvature,
    exitIsolation,
    swapFillStroke,
  } = ctx;
  const touchMetrics = touchWorkspaceMetrics(vectorPrefs);
  const toolButtonStyle = {
    width: touchMetrics.toolButtonWidthPx,
    ...(touchMetrics.toolButtonMinHeightPx
      ? { minHeight: touchMetrics.toolButtonMinHeightPx }
      : {}),
  };
  return (
    // Application region: panel-level tool shortcuts on the root;
    // focusable descendants (canvas, palette) are the tab stops.
    <div
      role="application"
      aria-label="Illustrator"
      className="flex h-full min-h-0"
      onKeyUp={(event) => {
        if (dragRef.current && (event.key === ' ' || event.key === '~' || event.key === '`')) {
          dragRef.current.space = false;
          dragRef.current.tilde = false;
        }
      }}
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        if (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT'
        )
          return;
        if (
          (event.key.toLowerCase() === 'p' && event.shiftKey && !event.metaKey && !event.ctrlKey) ||
          ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'i')
        ) {
          event.preventDefault();
          commit(
            { ...doc, perspective: { ...doc.perspective, visible: !doc.perspective.visible } },
            'Toggle perspective grid',
          );
          return;
        }
        if (event.key === 'Escape' && doc.viewPrefs.presentationMode) {
          commit(
            { ...doc, viewPrefs: { ...doc.viewPrefs, presentationMode: false } },
            'Exit presentation mode',
          );
          return;
        }
        if (event.key === 'Escape' && isolation) {
          exitIsolation();
          return;
        }
        if ((event.key === 'Escape' || event.key === 'Enter') && penSession) {
          event.preventDefault();
          finishPen(false);
          return;
        }
        if ((event.key === 'Escape' || event.key === 'Enter') && curvatureSession) {
          event.preventDefault();
          finishCurvature();
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key === '7') {
          event.preventDefault();
          if (selection.length >= 2)
            commit(
              makeClippingMask(
                doc,
                selection.map((n) => n.id),
              ),
            );
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'g') {
          event.preventDefault();
          if (event.shiftKey && selected?.kind === 'group') commit(ungroupNode(doc, selected.id));
          else if (selectedIds.length > 1) commit(groupNodes(doc, selectedIds));
          return;
        }
        if (event.metaKey || event.ctrlKey) {
          const k = event.key.toLowerCase();
          if (k === 'a') {
            event.preventDefault();
            selectMany(event.shiftKey ? [] : selectAll(doc));
          } else if (k === 'c' && selectedIds.length) {
            setClipboard(copyNodes(doc, selectedIds));
            setStatus(`Copied ${selectedIds.length}`);
          } else if (k === 'x' && selectedIds.length) {
            const result = cutNodes(doc, selectedIds);
            setClipboard(result.clipboard);
            commit(result.document);
            selectMany([]);
          } else if ((k === 'v' || k === 'f' || k === 'b') && clipboard) {
            event.preventDefault();
            const result = pasteClipboard(
              doc,
              clipboard,
              k === 'f' ? 'front' : k === 'b' ? 'back' : 'offset',
            );
            commit(result.document);
            selectMany(result.nodeIds);
          } else if (k === 'd' && lastTransform && selectedIds.length) {
            event.preventDefault();
            const result = applyTransformSpec(doc, selectedIds, lastTransform);
            commit(result.document);
            selectMany(result.nodeIds);
            setStatus('Transform again');
          }
          return;
        }
        if (event.key === 'Delete' || event.key === 'Backspace') {
          if (selectedSegment) {
            event.preventDefault();
            commit(
              deleteSegment(
                doc,
                selectedSegment.nodeId,
                selectedSegment.subpath,
                selectedSegment.anchor,
              ),
              'Delete segment',
            );
            setSelectedSegment(null);
            return;
          }
          if (anchorSelection.length) {
            event.preventDefault();
            commit(deleteAnchors(doc, anchorSelection), 'Delete anchors');
            setAnchorSelection([]);
            return;
          }
          if (selectedIds.length) {
            event.preventDefault();
            commit(deleteNodes(doc, selectedIds), 'Delete selection');
            selectMany([]);
            return;
          }
        }
        const key = event.key.toLowerCase();
        if (dragRef.current?.creating && (key === '~' || key === '`')) {
          dragRef.current.tilde = true;
          return;
        }
        if (dragRef.current?.creating && key === ' ') {
          dragRef.current.space = true;
          event.preventDefault();
          return;
        }
        if (dragRef.current?.creating && dragRef.current.shapeSpec && key.startsWith('arrow')) {
          event.preventDefault();
          dragRef.current.shapeSpec = arrowAdjustShape(
            dragRef.current.shapeSpec,
            key.slice(5) as 'up' | 'down' | 'left' | 'right',
          );
          setStatus(
            `Shape: sides ${dragRef.current.shapeSpec.sides ?? '—'}, radius ${dragRef.current.shapeSpec.cornerRadius ?? '—'}`,
          );
          return;
        }
        if (key.startsWith('arrow') && (selection.length || anchorSelection.length)) {
          event.preventDefault();
          const step = nudgeDistance(vectorPrefs, event.shiftKey);
          const dx = key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0;
          const dy = key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0;
          if (anchorSelection.length) {
            commit(moveAnchors(doc, anchorSelection, dx, dy), 'Nudge anchors');
            return;
          }
          const ids = new Set(selection.map((n) => n.id));
          commit(
            {
              ...doc,
              nodes: doc.nodes.map((n) =>
                ids.has(n.id) ? transformNode(n, translateMatrix(dx, dy)) : n,
              ),
            },
            'Nudge selection',
          );
          return;
        }
        if (key === '=') setTool('add-anchor');
        else if (key === '-') setTool('delete-anchor');
        else if (key === 'c' && event.shiftKey) setTool('anchor-point');
        else if (key === 'b' && event.shiftKey) setTool('blob');
        else if (key === 'e' && event.shiftKey) setTool('eraser');
        else if (key === 'e') setTool('free-transform');
        else if (key === '`' && event.shiftKey) setTool('curvature');
        else if (key === 'w' && !event.shiftKey) setTool('blend');
        else if (key === 'r' && event.shiftKey) setTool('warp');
        else if (key === 'b') setTool('paintbrush');
        else if (key === 'w' && event.shiftKey) setTool('width');
        else if (key === 's' && event.shiftKey) setTool('symbolism');
        else if (key === 't') setTool(event.shiftKey ? 'type-path' : 'text');
        else if (key === 'v') setTool('select');
        else if (key === 'a') setTool('direct');
        else if (key === 'q') setTool('lasso');
        else if (key === 'y') setTool('magic-wand');
        else if (key === 'p') setTool('pen');
        else if (key === 'n') setTool(event.shiftKey ? 'shaper' : 'pencil');
        else if (key === 'm' && event.shiftKey) setTool('shape-builder');
        else if (key === 'k') setTool('live-paint');
        else if (key === 'l' && event.shiftKey) setTool('live-paint-select');
        else if (key === 'c') setTool('scissors');
        else if (key === 'g') setTool('gradient');
        else if (key === 'u') setTool('mesh');
        if (!selected) return;
        if (key === 'x') swapFillStroke();
        else if (key === 'd') applyAppearance(defaultAppearance());
        else if (key === '/')
          applyAppearance(setProxyPaint(selected.appearance, 'fill', { type: 'none' }));
        else if (key === 'i') setTool('eyedropper');
        else if (key === 'o' && event.shiftKey) setTool('artboard');
      }}
    >
      <div
        className={`flex min-h-0 shrink-0 flex-col items-center overflow-x-hidden overflow-y-auto border-e p-1 ${doc.viewPrefs.presentationMode ? 'hidden' : ''}`}
        style={{ width: touchMetrics.railWidthPx, gap: touchMetrics.gapPx }}
        role="toolbar"
        aria-label="Tools"
      >
        {TOOLS.map((t) => (
          <Tip key={t.id} content={resolveVectorToolTip(vectorPrefs, t.label, t.shortcut)}>
            <Button
              variant={tool === t.id ? 'default' : 'ghost'}
              size="sm"
              className="shrink-0 text-xs leading-flat"
              style={toolButtonStyle}
              onClick={() => setTool(t.id)}
              aria-label={t.label}
              aria-pressed={tool === t.id}
            >
              {t.label.slice(0, 2)}
            </Button>
          </Tip>
        ))}
        <div
          className="relative mt-3 shrink-0"
          style={{
            width: touchMetrics.toolButtonWidthPx,
            height: touchMetrics.enabled ? 64 : 48,
          }}
        >
          <Tip
            content={resolveVectorToolTip(vectorPrefs, 'Stroke', 'Alt-click a swatch applies here')}
          >
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label="Stroke colour"
              className={`absolute right-0 bottom-0 ${touchMetrics.enabled ? 'size-11' : 'size-7'} rounded-sm border-4 bg-transparent`}
              style={{
                borderColor: selected
                  ? (paintBaseColor(proxyPaint(selected.appearance, 'stroke'), doc.swatches) ??
                    'transparent')
                  : 'transparent',
              }}
              onClick={() => setSidebarTab('appearance')}
            />
          </Tip>
          <Tip content={resolveVectorToolTip(vectorPrefs, 'Fill')}>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label="Fill colour"
              className={`absolute top-0 left-0 ${touchMetrics.enabled ? 'size-11' : 'size-7'} rounded-sm border`}
              style={{
                background: selected
                  ? (paintBaseColor(proxyPaint(selected.appearance, 'fill'), doc.swatches) ??
                    'transparent')
                  : 'transparent',
              }}
              onClick={() => setSidebarTab('swatches')}
            />
          </Tip>
        </div>
        <Tip content={resolveVectorToolTip(vectorPrefs, 'Swap fill and stroke', 'X')}>
          <Button
            size="sm"
            variant="ghost"
            className="shrink-0 text-xs leading-flat"
            style={toolButtonStyle}
            onClick={swapFillStroke}
          >
            ⇄
          </Button>
        </Tip>
        <Tip content={resolveVectorToolTip(vectorPrefs, 'Default fill/stroke', 'D')}>
          <Button
            size="sm"
            variant="ghost"
            className="shrink-0 text-xs leading-flat"
            style={toolButtonStyle}
            onClick={() => selected && applyAppearance(defaultAppearance())}
          >
            D
          </Button>
        </Tip>
      </div>
      <IllustratorCanvas ctx={ctx} />
      <IllustratorSidebar ctx={ctx} />
    </div>
  );
}
