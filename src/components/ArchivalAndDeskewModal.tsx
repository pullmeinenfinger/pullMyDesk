import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileArchive,
  FileCode2,
  Paperclip,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  applyDeskewToPdfBytes,
  attachLocalFilesToPdfBytes,
  detectPageSkewAngle,
  inspectPdfArchivalDetails,
  removeAttachmentFromPdfBytes,
  updatePdfMetadataBytes,
  type ArchivalInspectionReport,
  type PageSkewDetectionResult,
  type PdfEmbeddedAttachmentItem,
  type PdfFontInventoryItem,
} from '../services/archivalEngine';
import { useUiPreferences } from '../i18n/I18nContext';

export type ArchivalModalTab = 'attachments' | 'inspector' | 'deskew';

interface ArchivalAndDeskewModalProps {
  isOpen: boolean;
  initialTab?: ArchivalModalTab;
  fileName: string;
  sourceBytes: Uint8Array | null;
  pdfProxy: PDFDocumentProxy | null;
  docRevision: number;
  pageCount: number;
  activePageIndex: number;
  onClose: () => void;
  onApplyWorkspaceMutation: (label: string, nextBytes: Uint8Array) => Promise<void>;
  onToast: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadRawBytes(bytes: Uint8Array, outName: string, mime: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = outName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const ArchivalAndDeskewModal: React.FC<ArchivalAndDeskewModalProps> = ({
  isOpen,
  initialTab = 'attachments',
  sourceBytes,
  pdfProxy,
  docRevision,
  pageCount,
  activePageIndex,
  onClose,
  onApplyWorkspaceMutation,
  onToast,
}) => {
  const { t, fmt } = useUiPreferences();
  const [tab, setTab] = useState<ArchivalModalTab>(initialTab);
  const [busyMsg, setBusyMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Archival inspection report (attachments + metadata + fonts)
  const [report, setReport] = useState<ArchivalInspectionReport | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<PdfEmbeddedAttachmentItem | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  // Editable metadata fields
  const [metaForm, setMetaForm] = useState({
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: '',
    producer: '',
  });
  const [stripXmp, setStripXmp] = useState<boolean>(false);

  // Auto-Deskew state
  const [deskewPageIdx, setDeskewPageIdx] = useState<number>(0);
  const [skewMap, setSkewMap] = useState<Record<number, PageSkewDetectionResult>>({});
  const [anglesMap, setAnglesMap] = useState<Record<number, number>>({});
  const [deskewDpi, setDeskewDpi] = useState<number>(220);
  const [trimCornerZoom, setTrimCornerZoom] = useState<boolean>(true);
  const [showGridOverlay, setShowGridOverlay] = useState<boolean>(true);

  const refreshInspection = async (bytes: Uint8Array) => {
    try {
      const rep = await inspectPdfArchivalDetails(bytes);
      setReport(rep);
      setMetaForm({
        title: rep.metadata.title,
        author: rep.metadata.author,
        subject: rep.metadata.subject,
        keywords: rep.metadata.keywords,
        creator: rep.metadata.creator,
        producer: rep.metadata.producer,
      });
      if (rep.attachments.length > 0 && !previewAttachment) {
        const zug = rep.attachments.find((a) => a.isZugferdXml);
        if (zug) setPreviewAttachment(zug);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.archivalInspectFailed);
    }
  };

  useEffect(() => {
    if (!isOpen || !sourceBytes) return;
    setTab(initialTab);
    setErrorMsg('');
    setSuccessMsg('');
    setPreviewAttachment(null);
    setDeskewPageIdx(Math.max(0, Math.min(Math.max(0, pageCount - 1), activePageIndex)));
    refreshInspection(sourceBytes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, docRevision, initialTab]);

  // Auto-detect skew angle for currently viewed deskew page when opening Deskew tab
  useEffect(() => {
    if (!isOpen || tab !== 'deskew' || !pdfProxy) return;
    if (skewMap[deskewPageIdx]) return;

    let cancelled = false;
    setBusyMsg(fmt(t.archivalDeskewAnalyzingPage, { page: deskewPageIdx + 1 }));
    detectPageSkewAngle(pdfProxy, deskewPageIdx)
      .then((res) => {
        if (cancelled) return;
        setSkewMap((prev) => ({ ...prev, [deskewPageIdx]: res }));
        setAnglesMap((prev) =>
          prev[deskewPageIdx] !== undefined ? prev : { ...prev, [deskewPageIdx]: res.detectedAngleDeg }
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setBusyMsg('');
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, tab, pdfProxy, deskewPageIdx, skewMap]);

  if (!isOpen) return null;

  const formatFontEmbedStatus = (status: PdfFontInventoryItem['embedStatus']): string => {
    switch (status) {
      case 'Subset Embedded':
        return t.archivalFontSubsetEmbedded;
      case 'Embedded':
        return t.archivalFontEmbedded;
      case 'Standard 14 (Not Embedded)':
        return t.archivalFontStd14NotEmbedded;
      case 'Not Embedded':
        return t.archivalFontNotEmbedded;
    }
  };

  const localizeDeskewProgress = (msg: string): string => {
    const match = msg.match(/^Straightening Page (\d+) by ([+-]?\d+(?:\.\d+)?)°…$/);
    return match ? fmt(t.archivalDeskewProgressPage, { page: match[1], angle: match[2] }) : msg;
  };

  /* ---------------- Attachment Handlers ---------------- */
  const handleAttachSelectedFiles = async (fileList: FileList | null) => {
    if (!sourceBytes || !fileList || fileList.length === 0) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusyMsg(
      fmt(fileList.length === 1 ? t.archivalAttachingOne : t.archivalAttachingMany, {
        count: fileList.length,
      })
    );
    try {
      const payloads: { name: string; bytes: Uint8Array; mimeType?: string }[] = [];
      for (const f of Array.from(fileList)) {
        payloads.push({
          name: f.name,
          bytes: new Uint8Array(await f.arrayBuffer()),
          mimeType: f.type || undefined,
        });
      }
      const nextBytes = await attachLocalFilesToPdfBytes(sourceBytes, payloads);
      await onApplyWorkspaceMutation(
        fmt(payloads.length === 1 ? t.archivalUndoAttachOne : t.archivalUndoAttachMany, {
          count: payloads.length,
        }),
        nextBytes
      );
      await refreshInspection(nextBytes);
      setSuccessMsg(
        fmt(payloads.length === 1 ? t.archivalAttachSuccessOne : t.archivalAttachSuccessMany, {
          count: payloads.length,
        })
      );
      onToast(
        fmt(t.archivalAttachToast, { names: payloads.map((p) => p.name).join(', ') })
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.archivalAttachFailed);
    } finally {
      setBusyMsg('');
    }
  };

  const handleRemoveAttachment = async (name: string) => {
    if (!sourceBytes) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusyMsg(fmt(t.archivalRemovingAtt, { name }));
    try {
      const nextBytes = await removeAttachmentFromPdfBytes(sourceBytes, name);
      await onApplyWorkspaceMutation(fmt(t.archivalUndoRemoveAtt, { name }), nextBytes);
      if (previewAttachment?.name === name) setPreviewAttachment(null);
      await refreshInspection(nextBytes);
      setSuccessMsg(fmt(t.archivalRemoveSuccess, { name }));
      onToast(fmt(t.archivalRemoveToast, { name }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.archivalRemoveFailed);
    } finally {
      setBusyMsg('');
    }
  };

  /* ---------------- Metadata Handlers ---------------- */
  const handleSaveMetadata = async (sanitizeOnly = false) => {
    if (!sourceBytes) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusyMsg(sanitizeOnly ? t.archivalMetaSanitizing : t.archivalMetaUpdating);
    try {
      const fields = sanitizeOnly
        ? {
            title: '',
            author: '',
            subject: '',
            keywords: '',
            creator: '',
            producer: 'pullMyDesk',
          }
        : metaForm;
      const nextBytes = await updatePdfMetadataBytes(sourceBytes, fields, sanitizeOnly || stripXmp);
      await onApplyWorkspaceMutation(
        sanitizeOnly ? t.archivalUndoMetaSanitize : t.archivalUndoMetaUpdate,
        nextBytes
      );
      await refreshInspection(nextBytes);
      setSuccessMsg(
        sanitizeOnly ? t.archivalMetaSanitizeSuccess : t.archivalMetaSaveSuccess
      );
      onToast(sanitizeOnly ? t.archivalMetaSanitizeToast : t.archivalMetaSaveToast);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.archivalMetaFailed);
    } finally {
      setBusyMsg('');
    }
  };

  /* ---------------- Auto-Deskew Handlers ---------------- */
  const handleDetectAllPagesSkew = async () => {
    if (!pdfProxy) return;
    setErrorMsg('');
    setSuccessMsg('');
    const nextSkew: Record<number, PageSkewDetectionResult> = { ...skewMap };
    const nextAngles: Record<number, number> = { ...anglesMap };
    try {
      for (let i = 0; i < pdfProxy.numPages; i++) {
        setBusyMsg(
          fmt(t.archivalDetectingPageOf, { page: i + 1, total: pdfProxy.numPages })
        );
        const res = await detectPageSkewAngle(pdfProxy, i);
        nextSkew[i] = res;
        nextAngles[i] = res.detectedAngleDeg;
      }
      setSkewMap(nextSkew);
      setAnglesMap(nextAngles);
      const tiltedCount = Object.values(nextAngles).filter((a) => Math.abs(a) >= 0.1).length;
      setSuccessMsg(
        tiltedCount > 0
          ? fmt(
              pdfProxy.numPages === 1
                ? t.archivalSkewDetectedOne
                : t.archivalSkewDetectedMany,
              { tilted: tiltedCount, total: pdfProxy.numPages }
            )
          : fmt(
              pdfProxy.numPages === 1 ? t.archivalAllLevelOne : t.archivalAllLevelMany,
              { total: pdfProxy.numPages }
            )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.archivalDetectFailed);
    } finally {
      setBusyMsg('');
    }
  };

  const handleApplyDeskew = async () => {
    if (!sourceBytes || !pdfProxy) return;
    const queued = Object.entries(anglesMap).filter(([, deg]) => Math.abs(deg) >= 0.1);
    if (queued.length === 0) {
      setErrorMsg(t.archivalDeskewNoneQueued);
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBusyMsg(
      fmt(queued.length === 1 ? t.archivalDeskewBusyOne : t.archivalDeskewBusyMany, {
        count: queued.length,
      })
    );
    try {
      const { bytes, deskewedCount } = await applyDeskewToPdfBytes(
        sourceBytes,
        pdfProxy,
        anglesMap,
        {
          targetDpi: deskewDpi,
          trimCornerZoom,
          onProgress: (m) => setBusyMsg(localizeDeskewProgress(m)),
        }
      );
      await onApplyWorkspaceMutation(
        fmt(deskewedCount === 1 ? t.archivalUndoDeskewOne : t.archivalUndoDeskewMany, {
          count: deskewedCount,
        }),
        bytes
      );
      setSkewMap({});
      setAnglesMap({});
      setSuccessMsg(
        fmt(deskewedCount === 1 ? t.archivalDeskewSuccessOne : t.archivalDeskewSuccessMany, {
          count: deskewedCount,
          dpi: deskewDpi,
        })
      );
      onToast(
        fmt(deskewedCount === 1 ? t.archivalDeskewToastOne : t.archivalDeskewToastMany, {
          count: deskewedCount,
        })
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.archivalDeskewFailed);
    } finally {
      setBusyMsg('');
    }
  };

  const currentSkew = skewMap[deskewPageIdx];
  const currentAngle = anglesMap[deskewPageIdx] ?? 0;
  const queuedDeskewCount = Object.values(anglesMap).filter((a) => Math.abs(a) >= 0.1).length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="layout-studio-modal intel-studio-modal" onClick={(e) => e.stopPropagation()}>
        <input
          ref={attachInputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            handleAttachSelectedFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge archival-accent">
              <FileArchive size={18} />
            </div>
            <div>
              <h3>{t.archivalModalTitle}</h3>
              <span className="compress-sub">{t.archivalModalSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t.archivalCloseAria}
            title={t.archivalCloseAria}
          >
            <X size={18} />
          </button>
        </div>

        {/* 3-Tab Switcher */}
        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${tab === 'attachments' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('attachments');
            }}
          >
            <Paperclip size={15} />
            <span>
              {fmt(t.archivalTabAttachments, { count: report?.attachments.length ?? 0 })}
            </span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'inspector' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('inspector');
            }}
          >
            <FileCode2 size={15} />
            <span>
              {fmt(t.archivalTabInspector, { count: report?.fonts.length ?? 0 })}
            </span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'deskew' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('deskew');
            }}
          >
            <RotateCcw size={15} />
            <span>{t.archivalTabDeskew}</span>
          </button>
        </div>

        {busyMsg && (
          <div className="sketch-busy-banner" style={{ borderRadius: 8 }}>
            <Sparkles size={14} />
            <span>{busyMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="security-alert error">
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="security-alert success">
            <CheckCircle2 size={15} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* ============================================================
            TAB 1: EMBEDDED FILES / ZUGFeRD / PORTFOLIO ATTACHMENTS
           ============================================================ */}
        {tab === 'attachments' && (
          <div className="intel-scroll-body">
            <div className="intel-invoice-header-bar">
              <div>
                <strong>{t.archivalAttSectionTitle}</strong>
                <span className="intel-card-sub" style={{ marginLeft: 8 }}>
                  {t.archivalAttSectionSub}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                disabled={!sourceBytes || Boolean(busyMsg)}
                onClick={() => attachInputRef.current?.click()}
              >
                <Plus size={13} /> {t.archivalAttachBtn}
              </button>
            </div>

            {!report || report.attachments.length === 0 ? (
              <div className="intel-empty-box">
                {t.archivalAttEmptyBefore} <strong>+ {t.archivalAttachBtn}</strong>{' '}
                {t.archivalAttEmptyAfter}
              </div>
            ) : (
              <div className="archival-att-list">
                {report.attachments.map((att) => (
                  <div key={att.id} className="archival-att-row">
                    <div className="archival-att-info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <strong>{att.name}</strong>
                        {att.isZugferdXml && (
                          <span className="zugferd-badge">{t.archivalZugferdBadge}</span>
                        )}
                      </div>
                      <span className="intel-card-sub">
                        {att.mimeType} • {formatBytes(att.sizeBytes)}
                        {att.description ? ` • ${att.description}` : ''}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      {att.textPreview && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() =>
                            setPreviewAttachment(previewAttachment?.id === att.id ? null : att)
                          }
                        >
                          <Eye size={13} /> {t.archivalPreviewBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => {
                          downloadRawBytes(att.bytes, att.name, att.mimeType);
                          onToast(
                            fmt(t.archivalExtractToast, {
                              name: att.name,
                              size: formatBytes(att.sizeBytes),
                            })
                          );
                        }}
                      >
                        <Download size={13} /> {t.archivalExtractBtn}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs danger-text"
                        onClick={() => handleRemoveAttachment(att.name)}
                        title={t.archivalRemoveBtnTitle}
                        aria-label={t.archivalRemoveBtnTitle}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ZUGFeRD Structured Summary + Text/XML Inline Preview */}
            {previewAttachment && (
              <div className="intel-card">
                <div className="intel-card-head">
                  <strong>
                    {fmt(t.archivalInlinePreviewTitle, { name: previewAttachment.name })}
                  </strong>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    onClick={() => setPreviewAttachment(null)}
                    title={t.archivalClosePreviewTitle}
                    aria-label={t.archivalClosePreviewTitle}
                  >
                    <X size={13} />
                  </button>
                </div>

                {previewAttachment.zugferdSummary && (
                  <div className="zugferd-summary-grid">
                    <div>
                      <span>{t.archivalZugSeller}</span>
                      <strong>{previewAttachment.zugferdSummary.sellerName || '—'}</strong>
                    </div>
                    <div>
                      <span>{t.archivalZugBuyer}</span>
                      <strong>{previewAttachment.zugferdSummary.buyerName || '—'}</strong>
                    </div>
                    <div>
                      <span>{t.archivalZugInvoiceId}</span>
                      <strong>{previewAttachment.zugferdSummary.invoiceId || '—'}</strong>
                    </div>
                    <div>
                      <span>{t.archivalZugIssueDate}</span>
                      <strong>{previewAttachment.zugferdSummary.issueDate || '—'}</strong>
                    </div>
                    <div>
                      <span>{t.archivalZugGrandTotal}</span>
                      <strong className="intel-money">
                        {previewAttachment.zugferdSummary.grandTotal}{' '}
                        {previewAttachment.zugferdSummary.currency}
                      </strong>
                    </div>
                  </div>
                )}

                {previewAttachment.textPreview && (
                  <pre className="study-md-preview" style={{ maxHeight: 220, overflowY: 'auto' }}>
                    {previewAttachment.textPreview}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 2: METADATA EDITOR & EMBEDDED FONT INVENTORY AUDIT
           ============================================================ */}
        {tab === 'inspector' && report && (
          <div className="intel-scroll-body">
            <div className="intel-top-strip">
              <div className="intel-stats-pills">
                <span className="intel-stat-chip">
                  {fmt(
                    report.metadata.pageCount === 1
                      ? t.archivalPageCountOne
                      : t.archivalPageCountMany,
                    { count: report.metadata.pageCount }
                  )}
                </span>
                <span className="intel-stat-chip">{formatBytes(report.metadata.fileSizeBytes)}</span>
                <span className="intel-stat-chip">
                  {fmt(t.archivalXmpStreamStat, {
                    status: report.metadata.hasXmpMetadata
                      ? t.archivalXmpPresent
                      : t.archivalXmpNone,
                  })}
                </span>
                <span className="intel-stat-chip">
                  {fmt(t.archivalCreatedStat, { date: report.metadata.creationDateIso })}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs danger-text"
                disabled={Boolean(busyMsg)}
                onClick={() => handleSaveMetadata(true)}
                title={t.archivalSanitizeTitle}
              >
                <ShieldAlert size={13} /> {t.archivalSanitizeBtn}
              </button>
            </div>

            <div className="intel-invoice-form" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              <label className="print-field">
                <span>{t.archivalFieldTitle}</span>
                <input
                  type="text"
                  value={metaForm.title}
                  onChange={(e) => setMetaForm((p) => ({ ...p, title: e.target.value }))}
                />
              </label>
              <label className="print-field">
                <span>{t.archivalFieldAuthor}</span>
                <input
                  type="text"
                  value={metaForm.author}
                  onChange={(e) => setMetaForm((p) => ({ ...p, author: e.target.value }))}
                />
              </label>
              <label className="print-field">
                <span>{t.archivalFieldSubject}</span>
                <input
                  type="text"
                  value={metaForm.subject}
                  onChange={(e) => setMetaForm((p) => ({ ...p, subject: e.target.value }))}
                />
              </label>
              <label className="print-field">
                <span>{t.archivalFieldKeywords}</span>
                <input
                  type="text"
                  value={metaForm.keywords}
                  onChange={(e) => setMetaForm((p) => ({ ...p, keywords: e.target.value }))}
                />
              </label>
              <label className="print-field">
                <span>{t.archivalFieldCreator}</span>
                <input
                  type="text"
                  value={metaForm.creator}
                  onChange={(e) => setMetaForm((p) => ({ ...p, creator: e.target.value }))}
                />
              </label>
              <label className="print-field">
                <span>{t.archivalFieldProducer}</span>
                <input
                  type="text"
                  value={metaForm.producer}
                  onChange={(e) => setMetaForm((p) => ({ ...p, producer: e.target.value }))}
                />
              </label>
            </div>

            <div className="inspector-row-between">
              <label className="perm-check-item">
                <input
                  type="checkbox"
                  checked={stripXmp}
                  onChange={(e) => setStripXmp(e.target.checked)}
                />
                <span>{t.archivalStripXmpLabel}</span>
              </label>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                disabled={Boolean(busyMsg)}
                onClick={() => handleSaveMetadata(false)}
              >
                <Save size={13} /> {t.archivalSaveMetaBtn}
              </button>
            </div>

            {/* Deep Embedded Font Inventory Table */}
            <div className="intel-card">
              <div className="intel-card-head">
                <strong>
                  <Type size={14} />{' '}
                  {fmt(t.archivalFontInventoryTitle, { count: report.fonts.length })}
                </strong>
                <span className="intel-card-sub">{t.archivalFontInventorySub}</span>
              </div>

              {report.fonts.length === 0 ? (
                <p className="intel-muted">{t.archivalFontEmpty}</p>
              ) : (
                <div className="intel-lines-table-wrap">
                  <table className="intel-lines-table">
                    <thead>
                      <tr>
                        <th>{t.archivalFontColName}</th>
                        <th>{t.archivalFontColSubtype}</th>
                        <th>{t.archivalFontColEncoding}</th>
                        <th>{t.archivalFontColEmbedStatus}</th>
                        <th>{t.archivalFontColPages}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.fonts.map((f, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                            {f.name === 'Unnamed-Font' ? t.archivalFontUnnamed : f.name}
                          </td>
                          <td>{f.subtype === 'Unknown' ? t.archivalUnknown : f.subtype}</td>
                          <td>
                            {f.encoding === 'Custom Encoding'
                              ? t.archivalEncodingCustom
                              : f.encoding === 'Built-In'
                                ? t.archivalEncodingBuiltIn
                                : f.encoding}
                          </td>
                          <td>
                            <span
                              className={`font-status-pill ${
                                f.embedStatus.includes('Not Embedded')
                                  ? f.embedStatus.includes('Standard')
                                    ? 'std14'
                                    : 'missing'
                                  : 'embedded'
                              }`}
                            >
                              {formatFontEmbedStatus(f.embedStatus)}
                            </span>
                          </td>
                          <td style={{ color: 'var(--text-secondary)' }}>
                            {f.pages.length > 8
                              ? fmt(t.archivalFontPagesMore, {
                                  list: f.pages.slice(0, 6).join(', '),
                                  count: f.pages.length,
                                })
                              : f.pages.join(', ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: AUTO-DESKEW CROOKED SCANS (±0.1° TO ±15.0°)
           ============================================================ */}
        {tab === 'deskew' && (
          <div className="print-studio-body">
            <div className="print-controls-col">
              <div className="print-control-block">
                <span className="print-label">{t.archivalDeskewControlLabel}</span>
                <div className="print-stepper" style={{ justifyContent: 'space-between' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={deskewPageIdx <= 0}
                    onClick={() => setDeskewPageIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft size={14} /> {t.archivalPrevBtn}
                  </button>
                  <strong>
                    {fmt(t.archivalPageOfTotal, {
                      current: deskewPageIdx + 1,
                      total: Math.max(1, pageCount),
                    })}
                  </strong>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={deskewPageIdx >= pageCount - 1}
                    onClick={() => setDeskewPageIdx((i) => Math.min(pageCount - 1, i + 1))}
                  >
                    {t.archivalNextBtn} <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              <div className="print-two-col">
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={!pdfProxy || Boolean(busyMsg)}
                  onClick={async () => {
                    if (!pdfProxy) return;
                    setBusyMsg(fmt(t.archivalDetectingPage, { page: deskewPageIdx + 1 }));
                    try {
                      const res = await detectPageSkewAngle(pdfProxy, deskewPageIdx);
                      setSkewMap((prev) => ({ ...prev, [deskewPageIdx]: res }));
                      setAnglesMap((prev) => ({ ...prev, [deskewPageIdx]: res.detectedAngleDeg }));
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : t.archivalDetectFailed
                      );
                    } finally {
                      setBusyMsg('');
                    }
                  }}
                >
                  <Sparkles size={13} /> {t.archivalDetectCurrentBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={!pdfProxy || Boolean(busyMsg)}
                  onClick={handleDetectAllPagesSkew}
                >
                  <Sparkles size={13} /> {fmt(t.archivalDetectAllBtn, { count: pageCount })}
                </button>
              </div>

              <div className="intel-card">
                <div className="intel-card-head">
                  <strong>
                    {fmt(t.archivalDetectedSkewLabel, {
                      angle: currentSkew ? `${currentSkew.detectedAngleDeg.toFixed(1)}°` : '…',
                    })}
                  </strong>
                  {currentSkew && (
                    <span className="intel-card-sub">
                      {fmt(t.archivalConfidenceLabel, { pct: currentSkew.confidence })}
                    </span>
                  )}
                </div>

                <label className="print-field">
                  <span>
                    {t.archivalCorrectionRotLabel}{' '}
                    <strong>{(-currentAngle).toFixed(1)}°</strong>{' '}
                    {fmt(t.archivalSkewParen, { skew: currentAngle.toFixed(1) })}
                  </span>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={0.1}
                    value={currentAngle}
                    onChange={(e) =>
                      setAnglesMap((prev) => ({
                        ...prev,
                        [deskewPageIdx]: Number(e.target.value),
                      }))
                    }
                  />
                </label>

                <div className="print-pill-row">
                  <button
                    type="button"
                    className="print-mini-pill"
                    onClick={() =>
                      setAnglesMap((prev) => ({
                        ...prev,
                        [deskewPageIdx]: Math.round(((prev[deskewPageIdx] ?? 0) - 0.1) * 10) / 10,
                      }))
                    }
                  >
                    −0.1°
                  </button>
                  <button
                    type="button"
                    className="print-mini-pill"
                    onClick={() =>
                      setAnglesMap((prev) => ({ ...prev, [deskewPageIdx]: 0 }))
                    }
                  >
                    {t.archivalResetAngleBtn}
                  </button>
                  <button
                    type="button"
                    className="print-mini-pill"
                    onClick={() =>
                      setAnglesMap((prev) => ({
                        ...prev,
                        [deskewPageIdx]: Math.round(((prev[deskewPageIdx] ?? 0) + 0.1) * 10) / 10,
                      }))
                    }
                  >
                    +0.1°
                  </button>
                </div>
              </div>

              <label className="print-field">
                <span>{t.archivalRenderQualityLabel}</span>
                <select
                  value={deskewDpi}
                  onChange={(e) => setDeskewDpi(Number(e.target.value))}
                >
                  <option value={220}>{t.archivalDpi220Opt}</option>
                  <option value={300}>{t.archivalDpi300Opt}</option>
                </select>
              </label>

              <div className="print-checks-row">
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={trimCornerZoom}
                    onChange={(e) => setTrimCornerZoom(e.target.checked)}
                  />
                  <span>{t.archivalTrimZoomLabel}</span>
                </label>
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={showGridOverlay}
                    onChange={(e) => setShowGridOverlay(e.target.checked)}
                  />
                  <span>{t.archivalShowGridLabel}</span>
                </label>
              </div>
            </div>

            {/* Live Straightened Preview with Horizontal Alignment Grid */}
            <div className="print-preview-col">
              <div className="print-preview-bar">
                <span>
                  {t.archivalLivePreviewPrefix} <strong>{deskewPageIdx + 1}</strong> (
                  {t.archivalLivePreviewRotLabel}{' '}
                  <strong>{(-currentAngle).toFixed(1)}°</strong>)
                </span>
                <span className="intel-stat-chip">
                  {fmt(
                    queuedDeskewCount === 1
                      ? t.archivalQueuedDeskewOne
                      : t.archivalQueuedDeskewMany,
                    { count: queuedDeskewCount }
                  )}
                </span>
              </div>

              <div className="print-stage-center">
                <div className="deskew-preview-frame">
                  {currentSkew?.previewUrl ? (
                    <img
                      src={currentSkew.previewUrl}
                      alt={fmt(t.archivalPageAlt, { page: deskewPageIdx + 1 })}
                      style={{
                        transform: `rotate(${-currentAngle}deg) scale(${
                          trimCornerZoom
                            ? 1 + Math.min(0.08, Math.abs(Math.sin((currentAngle * Math.PI) / 180)) * 0.72)
                            : 1
                        })`,
                      }}
                    />
                  ) : (
                    <span className="intel-muted">{t.archivalRenderingPreview}</span>
                  )}
                  {showGridOverlay && <div className="deskew-grid-overlay" />}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="security-footer-bar">
          <span className="compress-sub">{t.archivalFooterNote}</span>
          <div className="security-footer-btns">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              {t.archivalCloseBtn}
            </button>
            {tab === 'deskew' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={queuedDeskewCount === 0 || Boolean(busyMsg)}
                onClick={handleApplyDeskew}
              >
                <RotateCcw size={14} />
                <span>
                  {fmt(
                    queuedDeskewCount === 1
                      ? t.archivalApplyDeskewOne
                      : t.archivalApplyDeskewMany,
                    { count: queuedDeskewCount || 0 }
                  )}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
