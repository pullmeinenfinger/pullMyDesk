import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Flame, Search, ShieldAlert, X } from 'lucide-react';
import type { RedactionZone } from '../types/pdf';
import type { RedactionSearchPattern } from '../services/redactionEngine';
import { useUiPreferences } from '../i18n/I18nContext';

interface RedactionRibbonProps {
  zones: RedactionZone[];
  fillColor: '#000000' | '#ffffff';
  overlayLabel: string;
  onChangeFillColor: (c: '#000000' | '#ffffff') => void;
  onChangeOverlayLabel: (label: string) => void;
  onSearchAndMark: (query: string, pattern: RedactionSearchPattern) => void;
  onClearZones: () => void;
  onBurnRedactions: () => void;
}

interface RedactionSurfaceProps {
  pageIndex: number;
  zones: RedactionZone[];
  fillColor: '#000000' | '#ffffff';
  overlayLabel: string;
  onAddZone: (zone: RedactionZone) => void;
  onRemoveZone: (id: string) => void;
}

export const RedactionRibbon: React.FC<RedactionRibbonProps> = ({
  zones,
  fillColor,
  overlayLabel,
  onChangeFillColor,
  onChangeOverlayLabel,
  onSearchAndMark,
  onClearZones,
  onBurnRedactions,
}) => {
  const { t, fmt } = useUiPreferences();
  const [query, setQuery] = useState<string>('');

  return (
    <div className="direct-edit-ribbon redact-ribbon">
      <div className="edit-ribbon-tools">
        <div className="inspector-group">
          <Search size={13} className="muted-icon" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) {
                onSearchAndMark(query, 'literal');
              }
            }}
            placeholder={t.redactSearchPlaceholder}
            className="mini-text-input wide"
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!query.trim()}
            onClick={() => onSearchAndMark(query, 'literal')}
          >
            {t.redactMarkAll}
          </button>
        </div>

        <div className="inspector-group">
          <span className="edit-status-hint">{t.redactAutoFindPii}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onSearchAndMark('', 'emails')}
          >
            {t.redactPiiEmails}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onSearchAndMark('', 'phones')}
          >
            {t.redactPiiPhones}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onSearchAndMark('', 'amounts')}
          >
            {t.redactPiiAmounts}
          </button>
        </div>

        <div className="inspector-group">
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${fillColor === '#000000' ? 'active-text-layer' : ''}`}
            onClick={() => onChangeFillColor('#000000')}
          >
            {t.redactBlackout}
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${fillColor === '#ffffff' ? 'active-text-layer' : ''}`}
            onClick={() => onChangeFillColor('#ffffff')}
          >
            {t.redactWhiteout}
          </button>
          <input
            type="text"
            value={overlayLabel}
            onChange={(e) => onChangeOverlayLabel(e.target.value)}
            placeholder={t.redactStampPlaceholder}
            className="mini-text-input"
            title={t.redactStampTitle}
          />
        </div>
      </div>

      <div className="edit-ribbon-commit">
        {zones.length === 0 ? (
          <span className="edit-status-hint">
            <ShieldAlert size={13} style={{ verticalAlign: 'middle' }} /> {t.redactDragHint}
          </span>
        ) : (
          <>
            <span className="pending-edits-pill redact-pill">
              {fmt(zones.length === 1 ? t.redactMarkSingular : t.redactMarkPlural, {
                count: zones.length,
              })}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClearZones}>
              <Eraser size={14} /> {t.redactClear}
            </button>
            <button
              type="button"
              className="btn btn-danger-solid btn-sm"
              onClick={onBurnRedactions}
              title={t.redactBurnTitle}
            >
              <Flame size={14} />
              <span>{fmt(t.redactBurnBtn, { count: zones.length })}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export const RedactionSurface: React.FC<RedactionSurfaceProps> = ({
  pageIndex,
  zones,
  fillColor,
  overlayLabel,
  onAddZone,
  onRemoveZone,
}) => {
  const { t } = useUiPreferences();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [drawRect, setDrawRect] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const pageZones = zones.filter((z) => z.pageIndex === pageIndex);

  useEffect(() => {
    if (!drawRect) return;

    const getPctPoint = (clientX: number, clientY: number) => {
      const el = surfaceRef.current;
      if (!el) return { x: 0, y: 0 };
      const r = el.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(100, ((clientX - r.left) / Math.max(1, r.width)) * 100)),
        y: Math.max(0, Math.min(100, ((clientY - r.top) / Math.max(1, r.height)) * 100)),
      };
    };

    const onMove = (e: PointerEvent) => {
      const pt = getPctPoint(e.clientX, e.clientY);
      setDrawRect((prev) => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
    };

    const onUp = () => {
      setDrawRect((finalRect) => {
        if (finalRect) {
          const x0 = Math.min(finalRect.startX, finalRect.curX);
          const y0 = Math.min(finalRect.startY, finalRect.curY);
          const w = Math.abs(finalRect.curX - finalRect.startX);
          const h = Math.abs(finalRect.curY - finalRect.startY);
          if (w > 1.2 && h > 0.8) {
            onAddZone({
              id: crypto.randomUUID(),
              pageIndex,
              xPercent: x0,
              yPercent: y0,
              widthPercent: w,
              heightPercent: h,
              fillColor,
              overlayLabel,
            });
          }
        }
        return null;
      });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [drawRect, pageIndex, fillColor, overlayLabel, onAddZone]);

  return (
    <div
      ref={surfaceRef}
      className="direct-edit-surface redact-crosshair"
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - r.left) / Math.max(1, r.width)) * 100;
        const y = ((e.clientY - r.top) / Math.max(1, r.height)) * 100;
        setDrawRect({ startX: x, startY: y, curX: x, curY: y });
      }}
    >
      {pageZones.map((z) => (
        <div
          key={z.id}
          className="redaction-zone-box"
          style={{
            left: `${z.xPercent}%`,
            top: `${z.yPercent}%`,
            width: `${z.widthPercent}%`,
            height: `${z.heightPercent}%`,
          }}
          title={t.redactZoneMarkedTitle}
        >
          {z.overlayLabel && <span className="redaction-zone-tag">{z.overlayLabel}</span>}
          <button
            type="button"
            className="redaction-zone-del"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRemoveZone(z.id);
            }}
            title={t.redactRemoveMarkTitle}
          >
            <X size={11} />
          </button>
        </div>
      ))}

      {drawRect && (
        <div
          className="redaction-zone-box drawing"
          style={{
            left: `${Math.min(drawRect.startX, drawRect.curX)}%`,
            top: `${Math.min(drawRect.startY, drawRect.curY)}%`,
            width: `${Math.abs(drawRect.curX - drawRect.startX)}%`,
            height: `${Math.abs(drawRect.curY - drawRect.startY)}%`,
          }}
        />
      )}
    </div>
  );
};
