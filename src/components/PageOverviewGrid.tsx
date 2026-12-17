import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  CheckSquare,
  CopyPlus,
  Crop,
  Eye,
  FilePlus2,
  GripVertical,
  PenTool,
  RotateCcw,
  RotateCw,
  ScanText,
  Scissors,
  Spline,
  Square,
  Trash2,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import type { PageMeta, PageScanStatus, PlacedSignature } from '../types/pdf';
import { renderPageThumbnail } from '../services/pdfEngine';
import { useUiPreferences } from '../i18n/I18nContext';

interface PageOverviewGridProps {
  pdfProxy: PDFDocumentProxy | null;
  docRevision: number;
  pagesMeta: PageMeta[];
  scanStatuses: PageScanStatus[];
  selectedPages: number[];
  activePageIndex: number;
  placedSignatures: PlacedSignature[];
  onSelectPages: (indices: number[]) => void;
  onOpenPageInViewer: (pageIndex: number) => void;
  onDuplicatePages: (indices: number[]) => void;
  onDeletePages: (indices: number[]) => void;
  onRotatePages: (indices: number[], degrees: number) => void;
  onReorderPage: (fromIndex: number, toIndex: number) => void;
  onAppendPdfClick: () => void;
  onOpenOcrForPage: (pageIndex: number) => void;
  onOpenPageLayoutTool?: (tab: 'split' | 'numbering' | 'watermark' | 'crop') => void;
  onSendPrintoutToCanvas?: () => void;
  onOpenUpscalerClick?: () => void;
}

interface ThumbnailCardProps {
  pdfProxy: PDFDocumentProxy;
  docRevision: number;
  meta: PageMeta;
  isScannedPage: boolean;
  thumbWidth: number;
  isSelected: boolean;
  isActive: boolean;
  signatureCount: number;
  canDelete: boolean;
  isDragOver: boolean;
  onToggleSelect: (index: number, shiftKey: boolean) => void;
  onOpenViewer: (index: number) => void;
  onDuplicate: (index: number) => void;
  onDelete: (index: number) => void;
  onRotate: (index: number) => void;
  onDragStart: (index: number) => void;
  onDragEnter: (index: number) => void;
  onDragEnd: () => void;
  onOcrClick: (index: number) => void;
}

const ThumbnailCard: React.FC<ThumbnailCardProps> = ({
  pdfProxy,
  docRevision,
  meta,
  isScannedPage,
  thumbWidth,
  isSelected,
  isActive,
  signatureCount,
  canDelete,
  isDragOver,
  onToggleSelect,
  onOpenViewer,
  onDuplicate,
  onDelete,
  onRotate,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onOcrClick,
}) => {
  const { t, fmt } = useUiPreferences();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [thumbSrc, setThumbSrc] = useState<string>('');
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsVisible(true);
        }
      },
      { rootMargin: '240px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    let cancelled = false;
    renderPageThumbnail(pdfProxy, docRevision, meta.index, Math.max(220, thumbWidth * 1.4))
      .then((url) => {
        if (!cancelled) setThumbSrc(url);
      })
      .catch((err) => console.error('Thumbnail render error:', err));
    return () => {
      cancelled = true;
    };
  }, [pdfProxy, docRevision, meta.index, thumbWidth, isVisible]);

  return (
    <div
      ref={cardRef}
      className={`thumb-card ${isSelected ? 'selected' : ''} ${isActive ? 'active-page' : ''} ${
        isDragOver ? 'drag-over' : ''
      }`}
      draggable
      onDragStart={() => onDragStart(meta.index)}
      onDragOver={(e) => {
        e.preventDefault();
        onDragEnter(meta.index);
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDragEnd();
      }}
      onDragEnd={onDragEnd}
      onClick={(e) => onToggleSelect(meta.index, e.shiftKey)}
      onDoubleClick={() => onOpenViewer(meta.index)}
    >
      <div className="thumb-card-top">
        <button
          type="button"
          className={`thumb-check-btn ${isSelected ? 'checked' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(meta.index, e.shiftKey);
          }}
          title={t.overviewExtraSelectPageTitle}
        >
          {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
          <span>
            {t.thumbPageLabel} {meta.pageNumber}
          </span>
        </button>

        <span className="thumb-drag-handle" title={t.overviewExtraDragReorderTitle}>
          <GripVertical size={15} />
        </span>
      </div>

      <div
        className="thumb-preview-wrap"
        style={{
          aspectRatio: `${meta.width} / ${meta.height}`,
        }}
      >
        {thumbSrc ? (
          <img src={thumbSrc} alt={`${t.thumbPageLabel} ${meta.pageNumber}`} draggable={false} />
        ) : (
          <div className="thumb-skeleton">{t.overviewExtraRendering}</div>
        )}

        {isScannedPage && (
          <button
            type="button"
            className="thumb-scan-badge"
            onClick={(e) => {
              e.stopPropagation();
              onOcrClick(meta.index);
            }}
            title={t.overviewExtraScanBadgeTitle}
          >
            <ScanText size={11} />
            <span>{t.overviewExtraScanOcrBadge}</span>
          </button>
        )}

        {signatureCount > 0 && (
          <div className="thumb-sig-badge" title={fmt(t.overviewExtraPlacedSignaturesTitle, { count: signatureCount })}>
            <PenTool size={11} />
            <span>{signatureCount}</span>
          </div>
        )}
      </div>

      <div className="thumb-actions" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="thumb-action-btn"
          onClick={() => onOpenViewer(meta.index)}
          title={t.overviewExtraEditSignPageTitle}
        >
          <Eye size={14} />
          <span>{t.thumbBtnView}</span>
        </button>
        <button
          type="button"
          className="thumb-action-btn primary-hover"
          onClick={() => onDuplicate(meta.index)}
          title={t.overviewExtraDuplicateOneTitle}
        >
          <CopyPlus size={14} />
          <span>{t.overviewDuplicate}</span>
        </button>
        <button
          type="button"
          className="thumb-action-btn"
          onClick={() => onRotate(meta.index)}
          title={t.overviewExtraRotate90CwTitle}
        >
          <RotateCw size={14} />
        </button>
        <button
          type="button"
          className="thumb-action-btn danger-hover"
          disabled={!canDelete}
          onClick={() => onDelete(meta.index)}
          title={canDelete ? t.overviewExtraDeleteOneTitle : t.overviewExtraMinOnePageTitle}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
};

export const PageOverviewGrid: React.FC<PageOverviewGridProps> = ({
  pdfProxy,
  docRevision,
  pagesMeta,
  scanStatuses,
  selectedPages,
  activePageIndex,
  placedSignatures,
  onSelectPages,
  onOpenPageInViewer,
  onDuplicatePages,
  onDeletePages,
  onRotatePages,
  onReorderPage,
  onAppendPdfClick,
  onOpenOcrForPage,
  onOpenPageLayoutTool,
  onSendPrintoutToCanvas,
  onOpenUpscalerClick,
}) => {
  const { t } = useUiPreferences();
  const [thumbWidth, setThumbWidth] = useState<number>(195);
  const [lastClickedIdx, setLastClickedIdx] = useState<number | null>(null);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const selectedSet = new Set(selectedPages);
  const scannedSet = new Set(
    scanStatuses.filter((s) => s.classification === 'scanned').map((s) => s.pageIndex)
  );
  const canDeleteSingle = pagesMeta.length > 1;
  const canDeleteBatch = selectedPages.length > 0 && selectedPages.length < pagesMeta.length;

  const handleToggleSelect = (index: number, shiftKey: boolean) => {
    if (shiftKey && lastClickedIdx !== null) {
      const start = Math.min(lastClickedIdx, index);
      const end = Math.max(lastClickedIdx, index);
      const range: number[] = [];
      for (let i = start; i <= end; i++) range.push(i);
      const merged = Array.from(new Set([...selectedPages, ...range])).sort((a, b) => a - b);
      onSelectPages(merged);
      return;
    }

    setLastClickedIdx(index);
    if (selectedSet.has(index)) {
      onSelectPages(selectedPages.filter((i) => i !== index));
    } else {
      onSelectPages([...selectedPages, index].sort((a, b) => a - b));
    }
  };

  const handleDragEnd = () => {
    if (dragFromIdx !== null && dragOverIdx !== null && dragFromIdx !== dragOverIdx) {
      onReorderPage(dragFromIdx, dragOverIdx);
    }
    setDragFromIdx(null);
    setDragOverIdx(null);
  };

  if (!pdfProxy) {
    return <div className="empty-viewer">{t.overviewExtraLoading}</div>;
  }

  return (
    <div className="overview-container">
      <div className="overview-toolbar">
        <div className="overview-toolbar-left">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              selectedPages.length === pagesMeta.length
                ? onSelectPages([])
                : onSelectPages(pagesMeta.map((p) => p.index))
            }
          >
            {selectedPages.length === pagesMeta.length ? (
              <>
                <Square size={15} /> {t.overviewClearSel}
              </>
            ) : (
              <>
                <CheckSquare size={15} /> {t.overviewSelectAll} ({pagesMeta.length})
              </>
            )}
          </button>

          <div className="toolbar-divider" />

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={selectedPages.length === 0}
            onClick={() => onDuplicatePages(selectedPages)}
            title={t.overviewExtraDuplicateSelectedTitle}
          >
            <CopyPlus size={15} />
            <span>
              {t.overviewDuplicate} {selectedPages.length > 0 ? `(${selectedPages.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={selectedPages.length === 0}
            onClick={() => onRotatePages(selectedPages, -90)}
            title={t.overviewExtraRotateSelectedCcwTitle}
          >
            <RotateCcw size={15} />
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={selectedPages.length === 0}
            onClick={() => onRotatePages(selectedPages, 90)}
            title={t.overviewExtraRotateSelectedCwTitle}
          >
            <RotateCw size={15} />
          </button>

          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={!canDeleteBatch}
            onClick={() => onDeletePages(selectedPages)}
            title={
              selectedPages.length >= pagesMeta.length
                ? t.overviewExtraCannotDeleteAllTitle
                : t.overviewExtraDeleteSelectedTitle
            }
          >
            <Trash2 size={15} />
            <span>
              {t.overviewDelete} {selectedPages.length > 0 ? `(${selectedPages.length})` : ''}
            </span>
          </button>

          <div className="toolbar-divider" />

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onAppendPdfClick}
            title={t.overviewExtraInsertFromPdfTitle}
          >
            <FilePlus2 size={15} />
            <span>{t.overviewMerge}</span>
          </button>

          {onOpenPageLayoutTool && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenPageLayoutTool('split')}
                title={t.overviewExtraExtractSplitTitle}
              >
                <Scissors size={15} />
                <span>
                  {selectedPages.length > 0
                    ? `${t.overviewExtract} (${selectedPages.length})`
                    : t.overviewExtract}
                </span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenPageLayoutTool('crop')}
                title={t.overviewExtraLayoutCropTitle}
              >
                <Crop size={15} />
                <span>{t.featLayoutTitle}</span>
              </button>
            </>
          )}

          {onOpenUpscalerClick && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenUpscalerClick}
              title={t.overviewExtraUpscalerTitle}
            >
              <Wand2 size={15} />
              <span>{t.featUpscaleTitle}</span>
            </button>
          )}

          {onSendPrintoutToCanvas && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onSendPrintoutToCanvas}
              title={t.overviewExtraSendCanvasTitle}
            >
              <Spline size={15} />
              <span>{t.overviewToCanvas}</span>
            </button>
          )}
        </div>

        <div className="overview-toolbar-right">
          <ZoomIn size={15} className="muted-icon" />
          <input
            type="range"
            min={140}
            max={280}
            value={thumbWidth}
            onChange={(e) => setThumbWidth(Number(e.target.value))}
            aria-label={t.overviewExtraThumbSizeAria}
            className="thumb-slider"
          />
        </div>
      </div>

      <div className="overview-hint">{t.overviewHintText}</div>

      <div
        className="overview-grid"
        style={{ '--thumb-min': `${thumbWidth}px` } as React.CSSProperties}
      >
        {pagesMeta.map((meta) => {
          const sigCount = placedSignatures.filter((s) => s.pageIndex === meta.index).length;
          return (
            <ThumbnailCard
              key={`${meta.index}-${meta.rotation}`}
              pdfProxy={pdfProxy}
              docRevision={docRevision}
              meta={meta}
              isScannedPage={scannedSet.has(meta.index)}
              thumbWidth={thumbWidth}
              isSelected={selectedSet.has(meta.index)}
              isActive={activePageIndex === meta.index}
              signatureCount={sigCount}
              canDelete={canDeleteSingle}
              isDragOver={dragOverIdx === meta.index && dragFromIdx !== meta.index}
              onToggleSelect={handleToggleSelect}
              onOpenViewer={onOpenPageInViewer}
              onDuplicate={(idx) => onDuplicatePages([idx])}
              onDelete={(idx) => onDeletePages([idx])}
              onRotate={(idx) => onRotatePages([idx], 90)}
              onDragStart={(idx) => setDragFromIdx(idx)}
              onDragEnter={(idx) => setDragOverIdx(idx)}
              onDragEnd={handleDragEnd}
              onOcrClick={onOpenOcrForPage}
            />
          );
        })}
      </div>
    </div>
  );
};
