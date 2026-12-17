import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ScanText, X } from 'lucide-react';
import type {
  PageMeta,
  PageScanStatus,
  PlacedSignature,
  ReadingThemeMode,
  StickyNoteComment,
} from '../types/pdf';
import { renderPageThumbnail, renderPdfPageToCanvas } from '../services/pdfEngine';
import { useUiPreferences } from '../i18n/I18nContext';

/* ============================================================================
 * 1. Lazy-Rendered PDF Page Tile (IntersectionObserver for Smooth 100+ Page Scroll
 *    & Facing Page in Two-Page Book Spread Mode)
 * ========================================================================== */
interface LazyPdfPageTileProps {
  pdfProxy: PDFDocumentProxy;
  docRevision: number;
  pageMeta: PageMeta;
  zoom: number;
  readingTheme: ReadingThemeMode;
  isActive?: boolean;
  onActivate: () => void;
  pageRefCallback?: (el: HTMLDivElement | null) => void;
  signaturesCount?: number;
  notesCount?: number;
}

export const LazyPdfPageTile: React.FC<LazyPdfPageTileProps> = ({
  pdfProxy,
  docRevision,
  pageMeta,
  zoom,
  readingTheme,
  isActive = false,
  onActivate,
  pageRefCallback,
  signaturesCount = 0,
  notesCount = 0,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  const widthPx = Math.max(120, Math.floor(pageMeta.width * zoom));
  const heightPx = Math.max(160, Math.floor(pageMeta.height * zoom));

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            break;
          }
        }
      },
      { rootMargin: '450px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible || !canvasRef.current) return;
    const task = renderPdfPageToCanvas(pdfProxy, pageMeta.index, canvasRef.current, zoom);
    task.promise.catch((err) => {
      if (err?.name !== 'RenderingCancelledException') {
        console.error('Lazy page render error:', err);
      }
    });
    return () => task.cancel();
  }, [isVisible, pdfProxy, docRevision, pageMeta.index, zoom]);

  return (
    <div
      ref={(el) => {
        hostRef.current = el;
        pageRefCallback?.(el);
      }}
      data-page-index={pageMeta.index}
      className={`pdf-page-surface lazy-page-tile ${isActive ? 'active-tile' : ''}`}
      style={{ width: `${widthPx}px`, height: `${heightPx}px` }}
      onClick={(e) => {
        e.stopPropagation();
        onActivate();
      }}
      title={`Click to focus Page ${pageMeta.pageNumber}`}
    >
      <canvas
        ref={canvasRef}
        className={`pdf-render-canvas reading-filter-${readingTheme}`}
      />
      <div className="lazy-page-corner-badge">
        <span>p.{pageMeta.pageNumber}</span>
        {signaturesCount > 0 && <span className="tile-meta-dot sig">{signaturesCount} sig</span>}
        {notesCount > 0 && <span className="tile-meta-dot note">{notesCount} note</span>}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. Collapsible Left Thumbnail Rail (Lazy Thumbnail Rendering + Auto-Follow)
 * ========================================================================== */
interface ThumbItemProps {
  pdfProxy: PDFDocumentProxy;
  docRevision: number;
  meta: PageMeta;
  isActive: boolean;
  isScanned: boolean;
  sigCount: number;
  noteCount: number;
  onSelect: () => void;
}

const RailThumbnailItem: React.FC<ThumbItemProps> = ({
  pdfProxy,
  docRevision,
  meta,
  isActive,
  isScanned,
  sigCount,
  noteCount,
  onSelect,
}) => {
  const { t } = useUiPreferences();
  const itemRef = useRef<HTMLButtonElement | null>(null);
  const [src, setSrc] = useState<string>('');
  const [nearViewport, setNearViewport] = useState(false);

  useEffect(() => {
    const el = itemRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNearViewport(true);
          io.disconnect();
        }
      },
      { rootMargin: '260px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!nearViewport) return;
    let cancelled = false;
    renderPageThumbnail(pdfProxy, docRevision, meta.index, 160)
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        // ignore thumbnail render failure
      });
    return () => {
      cancelled = true;
    };
  }, [nearViewport, pdfProxy, docRevision, meta.index]);

  useEffect(() => {
    if (isActive && itemRef.current) {
      itemRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [isActive]);

  const aspect = Math.max(0.55, Math.min(1.6, meta.width / Math.max(1, meta.height)));

  return (
    <button
      ref={itemRef}
      type="button"
      className={`thumb-rail-card ${isActive ? 'active' : ''}`}
      onClick={onSelect}
      title={`Jump to Page ${meta.pageNumber}`}
    >
      <div className="thumb-rail-preview" style={{ aspectRatio: `${aspect}` }}>
        {src ? (
          <img src={src} alt={`Page ${meta.pageNumber}`} loading="lazy" />
        ) : (
          <span className="thumb-rail-placeholder">{meta.pageNumber}</span>
        )}
        {isScanned && (
          <span className="thumb-rail-scan-dot" title={t.vtScannedPageNoSelectable}>
            <ScanText size={10} />
          </span>
        )}
      </div>
      <div className="thumb-rail-footer">
        <span className="thumb-rail-num">{meta.pageNumber}</span>
        {(sigCount > 0 || noteCount > 0) && (
          <span className="thumb-rail-badges">
            {sigCount > 0 ? `${sigCount}S` : ''}
            {sigCount > 0 && noteCount > 0 ? '·' : ''}
            {noteCount > 0 ? `${noteCount}N` : ''}
          </span>
        )}
      </div>
    </button>
  );
};

interface ViewerThumbnailRailProps {
  pdfProxy: PDFDocumentProxy;
  docRevision: number;
  pagesMeta: PageMeta[];
  scanStatuses: PageScanStatus[];
  placedSignatures: PlacedSignature[];
  stickyNotes: StickyNoteComment[];
  activePageIndex: number;
  embedded?: boolean;
  onSelectPage: (pageIndex: number) => void;
  onClose: () => void;
}

export const ViewerThumbnailRail: React.FC<ViewerThumbnailRailProps> = ({
  pdfProxy,
  docRevision,
  pagesMeta,
  scanStatuses,
  placedSignatures,
  stickyNotes,
  activePageIndex,
  embedded = false,
  onSelectPage,
  onClose,
}) => {
  const { t } = useUiPreferences();
  const content = (
    <div className="thumb-rail-scroll">
      {pagesMeta.map((meta) => (
        <RailThumbnailItem
          key={`${docRevision}-${meta.index}`}
          pdfProxy={pdfProxy}
          docRevision={docRevision}
          meta={meta}
          isActive={meta.index === activePageIndex}
          isScanned={scanStatuses[meta.index]?.classification === 'scanned'}
          sigCount={placedSignatures.filter((s) => s.pageIndex === meta.index).length}
          noteCount={stickyNotes.filter((n) => n.pageIndex === meta.index).length}
          onSelect={() => onSelectPage(meta.index)}
        />
      ))}
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <aside className="viewer-thumb-rail" aria-label={t.viewerPagesHeading}>
      <div className="thumb-rail-head">
        <strong>
          {t.viewerPagesHeading} ({pagesMeta.length})
        </strong>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onClose}
          title={t.vtCollapseThumbnailRail}
        >
          <X size={13} />
        </button>
      </div>
      {content}
    </aside>
  );
};

/* ============================================================================
 * 3. Two-Page Book Spread Helper (Cover Standalone vs Paired Spreads)
 * ========================================================================== */
export function resolveBookSpreadPair(
  activePageIndex: number,
  totalPages: number,
  coverStandalone: boolean
): { leftPageIndex: number | null; rightPageIndex: number | null; prevSpreadPage: number | null; nextSpreadPage: number | null } {
  if (totalPages <= 1) {
    return { leftPageIndex: 0, rightPageIndex: null, prevSpreadPage: null, nextSpreadPage: null };
  }

  if (coverStandalone) {
    // Page 0 (Cover) displays solo on right/center; then [1,2], [3,4], ...
    if (activePageIndex === 0) {
      return {
        leftPageIndex: null,
        rightPageIndex: 0,
        prevSpreadPage: null,
        nextSpreadPage: totalPages > 1 ? 1 : null,
      };
    }
    const left = activePageIndex % 2 === 1 ? activePageIndex : activePageIndex - 1;
    const right = left + 1 < totalPages ? left + 1 : null;
    const prev = left === 1 ? 0 : Math.max(0, left - 2);
    const next = left + 2 < totalPages ? left + 2 : null;
    return { leftPageIndex: left, rightPageIndex: right, prevSpreadPage: prev, nextSpreadPage: next };
  }

  // Standard 2-up paired spreads: [0,1], [2,3], [4,5], ...
  const left = activePageIndex % 2 === 0 ? activePageIndex : activePageIndex - 1;
  const right = left + 1 < totalPages ? left + 1 : null;
  const prev = left - 2 >= 0 ? left - 2 : null;
  const next = left + 2 < totalPages ? left + 2 : null;
  return { leftPageIndex: left, rightPageIndex: right, prevSpreadPage: prev, nextSpreadPage: next };
}
