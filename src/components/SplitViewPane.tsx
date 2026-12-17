import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  FileText,
  FileUp,
  Link2,
  Link2Off,
  Maximize2,
  Rows3,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { OpenDocumentTab, PageMeta, ReadingThemeMode } from '../types/pdf';
import { inspectPagesMeta, openPdfForRendering } from '../services/pdfEngine';
import { useUiPreferences } from '../i18n/I18nContext';

interface SplitViewPaneProps {
  tabs: OpenDocumentTab[];
  activeTabId: string;
  activePdfProxy: PDFDocumentProxy | null;
  activePdfBytes: Uint8Array | null;
  activeFileName: string;
  activeDocRevision: number;
  activeLeftPageIndex: number;
  splitTabId: string; // 'same' | OpenDocumentTab['id']
  syncPages: boolean;
  readingTheme: ReadingThemeMode;
  onChangeSplitTabId: (nextTabId: string) => void;
  onToggleSyncPages: () => void;
  onSwapPanes: () => void;
  onCopyPageToLeftActive: (sourcePdfBytes: Uint8Array, sourcePageIndex: number, sourceName: string) => void;
  onOpenExternalFileIntoSplit: () => void;
  onCloseSplit: () => void;
}

interface SplitCanvasPageProps {
  pdfProxy: PDFDocumentProxy;
  meta: PageMeta;
  scale: number;
  readingTheme: ReadingThemeMode;
  isCurrent: boolean;
  onSelect: () => void;
}

const SplitCanvasPage: React.FC<SplitCanvasPageProps> = ({
  pdfProxy,
  meta,
  scale,
  readingTheme,
  isCurrent,
  onSelect,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setVisible(true);
      },
      { rootMargin: '280px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;

    (async () => {
      try {
        const page = await pdfProxy.getPage(meta.pageNumber);
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const vp = page.getViewport({ scale });
        const renderVp = page.getViewport({ scale: scale * dpr });

        canvas.width = Math.max(1, Math.floor(renderVp.width));
        canvas.height = Math.max(1, Math.floor(renderVp.height));
        canvas.style.width = `${Math.floor(vp.width)}px`;
        canvas.style.height = `${Math.floor(vp.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        renderTask = page.render({ canvasContext: ctx, viewport: renderVp });
        await renderTask.promise;
      } catch {
        // ignore cancellation errors
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [visible, pdfProxy, meta.pageNumber, scale]);

  const estW = Math.round(meta.width * scale);
  const estH = Math.round(meta.height * scale);

  return (
    <div
      ref={hostRef}
      className={`split-page-frame pdf-page-surface ${isCurrent ? 'active-split-page' : ''}`}
      style={{ width: estW, minHeight: estH }}
      onClick={onSelect}
    >
      <canvas
        ref={canvasRef}
        className={`pdf-render-canvas reading-filter-${readingTheme}`}
        style={{ width: estW, height: estH }}
      />
      <span className={`lazy-page-corner-badge ${isCurrent ? 'active-corner' : ''}`}>
        p.{meta.pageNumber}
      </span>
    </div>
  );
};

export const SplitViewPane: React.FC<SplitViewPaneProps> = ({
  tabs,
  activeTabId,
  activePdfProxy,
  activePdfBytes,
  activeFileName,
  activeDocRevision,
  activeLeftPageIndex,
  splitTabId,
  syncPages,
  readingTheme,
  onChangeSplitTabId,
  onToggleSyncPages,
  onSwapPanes,
  onCopyPageToLeftActive,
  onOpenExternalFileIntoSplit,
  onCloseSplit,
}) => {
  const { t } = useUiPreferences();
  const [secondaryProxy, setSecondaryProxy] = useState<PDFDocumentProxy | null>(null);
  const [pagesMeta, setPagesMeta] = useState<PageMeta[]>([]);
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [scale, setScale] = useState<number>(0.92);
  const [layoutMode, setLayoutMode] = useState<'single' | 'continuous'>('single');
  const [loading, setLoading] = useState<boolean>(false);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const ownedProxyRef = useRef<PDFDocumentProxy | null>(null);

  const isSameDoc = splitTabId === 'same' || splitTabId === activeTabId;
  const targetTab = isSameDoc ? null : tabs.find((tb) => tb.id === splitTabId) || null;
  const effectiveBytes = isSameDoc ? activePdfBytes : targetTab?.pdfBytes || activePdfBytes;
  const effectiveFileName = isSameDoc ? activeFileName : targetTab?.fileName || activeFileName;

  // Open or share PDFDocumentProxy safely without leaking memory
  useEffect(() => {
    let cancelled = false;

    const cleanupOwned = () => {
      if (ownedProxyRef.current) {
        ownedProxyRef.current.destroy().catch(() => {});
        ownedProxyRef.current = null;
      }
    };

    if (isSameDoc) {
      cleanupOwned();
      setSecondaryProxy(activePdfProxy);
      if (activePdfProxy) {
        inspectPagesMeta(activePdfProxy)
          .then((metas) => {
            if (!cancelled) {
              setPagesMeta(metas);
              setPageIndex((p) => Math.max(0, Math.min(metas.length - 1, p)));
            }
          })
          .catch(() => {});
      }
      return () => {
        cancelled = true;
      };
    }

    if (!effectiveBytes) {
      cleanupOwned();
      setSecondaryProxy(null);
      setPagesMeta([]);
      return;
    }

    setLoading(true);
    openPdfForRendering(effectiveBytes)
      .then(async (proxy) => {
        if (cancelled) {
          proxy.destroy().catch(() => {});
          return;
        }
        cleanupOwned();
        ownedProxyRef.current = proxy;
        const metas = await inspectPagesMeta(proxy);
        if (cancelled) return;
        setSecondaryProxy(proxy);
        setPagesMeta(metas);
        setPageIndex(0);
      })
      .catch(() => {
        if (!cancelled) {
          setSecondaryProxy(null);
          setPagesMeta([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSameDoc, activePdfProxy, activeDocRevision, effectiveBytes]);

  // Destroy owned proxy on unmount
  useEffect(() => {
    return () => {
      if (ownedProxyRef.current) {
        ownedProxyRef.current.destroy().catch(() => {});
        ownedProxyRef.current = null;
      }
    };
  }, []);

  // Sync page with Left Active Pane when `syncPages` is ON
  useEffect(() => {
    if (!syncPages || pagesMeta.length === 0) return;
    const clamped = Math.max(0, Math.min(pagesMeta.length - 1, activeLeftPageIndex));
    setPageIndex(clamped);
    if (layoutMode === 'continuous' && scrollWrapRef.current) {
      const children = scrollWrapRef.current.querySelectorAll('.split-page-frame');
      const targetEl = children[clamped] as HTMLElement | undefined;
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [syncPages, activeLeftPageIndex, pagesMeta.length, layoutMode]);

  const handleFitWidth = () => {
    const cur = pagesMeta[pageIndex];
    const host = scrollWrapRef.current;
    if (!cur || !host) return;
    const availW = Math.max(200, host.clientWidth - 36);
    const nextScale = Math.max(0.45, Math.min(2.2, availW / cur.width));
    setScale(Math.round(nextScale * 100) / 100);
  };

  const currentMeta = pagesMeta[pageIndex] || null;
  const otherTabs = tabs.filter((tb) => tb.id !== activeTabId);

  return (
    <aside className="split-pane-shell" aria-label={t.vtSecondarySplitViewDocument}>
      {/* Row 1: Document Picker + Cross-Tab Actions */}
      <div className="split-pane-header">
        <div className="split-pane-picker-group">
          <select
            className="split-doc-select"
            value={isSameDoc ? 'same' : targetTab?.id || 'same'}
            onChange={(e) => onChangeSplitTabId(e.target.value)}
            title={t.vtChooseDocumentForRight}
          >
            <option value="same">{t.splitSameDoc} — {activeFileName}</option>
            {otherTabs.map((tb) => (
              <option key={tb.id} value={tb.id}>
                {tb.fileName} ({tb.pageCount}p)
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onOpenExternalFileIntoSplit}
            title={t.splitOpenFile}
          >
            <FileUp size={13} />
          </button>
        </div>

        <div className="split-pane-head-actions">
          {!isSameDoc && (
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={onSwapPanes}
              title={t.vtSwapRightDocumentInto}
            >
              <ArrowLeftRight size={13} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onCloseSplit}
            title={t.splitCloseBtn}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Row 2: Independent Nav, Zoom, Layout, Sync & Copy Page -> Left */}
      <div className="split-pane-subbar">
        <div className="split-subbar-group">
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            disabled={pageIndex <= 0}
            onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
            title={t.vtPreviousPage}
          >
            <ChevronLeft size={14} />
          </button>
          <span className="split-page-counter">
            {pagesMeta.length > 0 ? `${pageIndex + 1} / ${pagesMeta.length}` : '0 / 0'}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            disabled={pageIndex >= pagesMeta.length - 1}
            onClick={() => setPageIndex((p) => Math.min(pagesMeta.length - 1, p + 1))}
            title={t.vtNextPage}
          >
            <ChevronRight size={14} />
          </button>

          <div className="toolbar-divider" />

          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setScale((s) => Math.max(0.45, Math.round((s - 0.12) * 100) / 100))}
            title={t.vtZoomOut}
          >
            <ZoomOut size={13} />
          </button>
          <span className="split-zoom-label">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setScale((s) => Math.min(2.2, Math.round((s + 0.12) * 100) / 100))}
            title={t.vtZoomIn}
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={handleFitWidth}
            title={t.vtFitWidth}
          >
            <Maximize2 size={12} />
          </button>
        </div>

        <div className="split-subbar-group">
          <button
            type="button"
            className={`btn btn-ghost btn-xs ${layoutMode === 'continuous' ? 'active-toggle' : ''}`}
            onClick={() => setLayoutMode((m) => (m === 'single' ? 'continuous' : 'single'))}
            title={layoutMode === 'single' ? 'Switch to continuous scroll' : 'Switch to single page'}
          >
            {layoutMode === 'continuous' ? <Rows3 size={13} /> : <FileText size={13} />}
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-xs ${syncPages ? 'active-toggle' : ''}`}
            onClick={onToggleSyncPages}
            title={t.vtSynchronizePageNavigationWith}
          >
            {syncPages ? <Link2 size={13} /> : <Link2Off size={13} />}
            <span>{t.splitSyncScroll}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            disabled={!effectiveBytes || !currentMeta}
            onClick={() => {
              if (effectiveBytes) {
                onCopyPageToLeftActive(effectiveBytes, pageIndex, effectiveFileName);
              }
            }}
            title={`Copy Page ${pageIndex + 1} from "${effectiveFileName}" into active left PDF`}
          >
            <ArrowLeft size={12} />
            <span>{t.splitCopyPageLeft}</span>
          </button>
        </div>
      </div>

      {/* Render Stage */}
      <div ref={scrollWrapRef} className="split-pane-canvas-scroll">
        {loading || !secondaryProxy ? (
          <div className="split-pane-empty">Loading “{effectiveFileName}”…</div>
        ) : layoutMode === 'single' && currentMeta ? (
          <SplitCanvasPage
            key={`${effectiveFileName}-${currentMeta.pageNumber}-${activeDocRevision}`}
            pdfProxy={secondaryProxy}
            meta={currentMeta}
            scale={scale}
            readingTheme={readingTheme}
            isCurrent
            onSelect={() => {}}
          />
        ) : (
          <div className="split-continuous-stack">
            {pagesMeta.map((meta) => (
              <SplitCanvasPage
                key={`${effectiveFileName}-${meta.pageNumber}-${activeDocRevision}`}
                pdfProxy={secondaryProxy}
                meta={meta}
                scale={scale}
                readingTheme={readingTheme}
                isCurrent={meta.index === pageIndex}
                onSelect={() => setPageIndex(meta.index)}
              />
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
