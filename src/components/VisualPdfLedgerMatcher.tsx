import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useUiPreferences } from '../i18n/I18nContext';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  FileUp,
  Sparkles,
  X,
} from 'lucide-react';
import type { SelectableTextSpan } from '../types/pdf';
import {
  extractPageSelectableSpans,
  openPdfForRendering,
  renderPdfPageToCanvas,
} from '../services/pdfEngine';
import { parseLocalizedMoney } from '../services/documentIntelligenceEngine';
import type { LedgerRow, LedgerWorkspaceDoc } from '../services/ledgerPresets';
import {
  buildCleanArchivalPdfName,
  findBestMatchingEntityInText,
  matchPdfBytesToNewLedgerRow,
  recomputeLedgerRow,
  saveLinkedPdfBlob,
} from '../services/ledgerEngine';

interface VisualPdfLedgerMatcherProps {
  initialPdfBytes: Uint8Array | null;
  initialPdfFileName: string;
  workspace: LedgerWorkspaceDoc;
  onCommitRow: (row: LedgerRow) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const VisualPdfLedgerMatcher: React.FC<VisualPdfLedgerMatcherProps> = ({
  initialPdfBytes,
  initialPdfFileName,
  workspace,
  onCommitRow,
  onClose,
  onToast,
}) => {
  const { t } = useUiPreferences();
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(initialPdfBytes);
  const [pdfName, setPdfName] = useState<string>(initialPdfFileName || 'document.pdf');
  const [pageIdx, setPageIdx] = useState<number>(0);
  const [pageCount, setPageCount] = useState<number>(0);
  const [spans, setSpans] = useState<SelectableTextSpan[]>([]);
  const [lastPickedText, setLastPickedText] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);

  // Build initial blank draft row
  const [draftRow, setDraftRow] = useState<LedgerRow>(() => {
    const today = new Date().toISOString().slice(0, 10);
    const base: LedgerRow = {
      id: crypto.randomUUID(),
      entity_id: workspace.entities[0]?.id || '',
      doc_date: today,
      due_date: today,
      period: today.slice(0, 7),
      doc_no: '',
      pdf_file: initialPdfFileName || '',
      pdf_sha256: '',
    };
    for (const col of workspace.schema.ledgerColumns) {
      if (base[col.key] === undefined) base[col.key] = col.defaultValue ?? '';
    }
    return recomputeLedgerRow(base, workspace.schema.ledgerColumns);
  });

  // Currently armed field key for click-to-fill from PDF text boxes
  const editableCols = useMemo(
    () => workspace.schema.ledgerColumns.filter((c) => c.type !== 'formula'),
    [workspace.schema.ledgerColumns]
  );
  const [armedField, setArmedField] = useState<string>('doc_no');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const proxyRef = useRef<PDFDocumentProxy | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load PDF proxy whenever pdfBytes changes
  useEffect(() => {
    let cancelled = false;
    if (proxyRef.current) {
      proxyRef.current.destroy();
      proxyRef.current = null;
    }
    if (!pdfBytes) {
      setPageCount(0);
      setSpans([]);
      return;
    }

    (async () => {
      try {
        const proxy = await openPdfForRendering(pdfBytes);
        if (cancelled) {
          proxy.destroy();
          return;
        }
        proxyRef.current = proxy;
        setPageCount(proxy.numPages);
        setPageIdx(0);
      } catch (err) {
        if (!cancelled) {
          onToast(err instanceof Error ? err.message : 'Could not render PDF in Split Matcher.');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (proxyRef.current) {
        proxyRef.current.destroy();
        proxyRef.current = null;
      }
    };
  }, [pdfBytes, onToast]);

  // Render active page + extract clickable text spans
  useEffect(() => {
    const proxy = proxyRef.current;
    const canvas = canvasRef.current;
    if (!proxy || !canvas || pageCount === 0) return;

    let cancelled = false;
    (async () => {
      try {
        await renderPdfPageToCanvas(proxy, pageIdx, canvas, 1.35);
        const extracted = await extractPageSelectableSpans(proxy, pageIdx);
        if (!cancelled) setSpans(extracted);
      } catch {
        // ignore transient render cancel
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pageIdx, pageCount, pdfBytes]);

  const computedDraft = useMemo(
    () => recomputeLedgerRow(draftRow, workspace.schema.ledgerColumns),
    [draftRow, workspace.schema.ledgerColumns]
  );

  const handleFieldChange = (key: string, value: string) => {
    setDraftRow((prev) =>
      recomputeLedgerRow({ ...prev, [key]: value }, workspace.schema.ledgerColumns)
    );
  };

  const handleAutoParseAll = async () => {
    if (!pdfBytes) return;
    setBusy(true);
    try {
      const res = await matchPdfBytesToNewLedgerRow(pdfBytes, pdfName, workspace, false);
      setDraftRow(res.row);
      onToast(`Auto-parsed "${pdfName}" (${res.matchReason})`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Auto-parse failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSpanClick = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    setLastPickedText(text);

    if (armedField === 'entity_id') {
      const match = findBestMatchingEntityInText(text, workspace.entities, workspace.schema);
      if (match.entity) {
        handleFieldChange('entity_id', match.entity.id);
        onToast(`Matched entity: ${match.entity[workspace.schema.entityPrimaryNameKey]} (${match.reason})`);
      } else {
        onToast(`No entity matched "${text}" — select manually or click Tax ID / IBAN / Name.`);
      }
      return;
    }

    const col = workspace.schema.ledgerColumns.find((c) => c.key === armedField);
    if (!col) return;

    if (col.type === 'currency' || col.type === 'number') {
      const num = parseLocalizedMoney(text);
      if (num !== null) {
        handleFieldChange(col.key, num.toFixed(2));
        return;
      }
    }

    if (col.type === 'date') {
      // Convert DD.MM.YYYY or DD/MM/YYYY into YYYY-MM-DD for <input type="date">
      const dmy = text.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
      if (dmy) {
        handleFieldChange(
          col.key,
          `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
        );
        return;
      }
    }

    handleFieldChange(col.key, text);
  };

  const handleCommit = async () => {
    const finalRow: LedgerRow = { ...computedDraft };
    if (pdfBytes) {
      const ent = workspace.entities.find((e) => e.id === finalRow.entity_id);
      const cleanName = buildCleanArchivalPdfName(finalRow, ent, workspace.schema, pdfName);
      const saved = await saveLinkedPdfBlob(cleanName, pdfBytes);
      finalRow.pdf_file = saved.fileName;
      finalRow.pdf_sha256 = saved.sha256;
    }
    onCommitRow(finalRow);
    onToast(`Logged "${finalRow.doc_no || finalRow.pdf_file || 'row'}" into ledger.csv!`);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog visual-matcher-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) {
              setPdfName(f.name);
              setPdfBytes(new Uint8Array(await f.arrayBuffer()));
            }
            e.target.value = '';
          }}
        />

        <div className="modal-header">
          <div className="modal-title-group">
            <Crosshair size={18} style={{ color: 'var(--mint-fg)' }} />
            <div>
              <h3>{t.lgSplitScreenVisualPdf}</h3>
              <span className="compress-sub">
                Select any field on the right to arm it, then click words/numbers directly on the PDF on the left.
              </span>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="visual-matcher-body">
          {/* LEFT PANE: Interactive Clickable PDF Page */}
          <div className="visual-matcher-pdf-pane">
            <div className="visual-matcher-pdf-bar">
              <button
                className="btn-secondary-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileUp size={13} /> {t.lgOpenBillSlipPdf}
              </button>
              <button
                className="btn-accent-sm"
                disabled={!pdfBytes || busy}
                onClick={() => void handleAutoParseAll()}
              >
                <Sparkles size={13} /> {busy ? 'Parsing…' : 'Auto-Fill All'}
              </button>
              {pageCount > 1 && (
                <div className="visual-matcher-pager">
                  <button
                    className="ledger-icon-btn"
                    disabled={pageIdx <= 0}
                    onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span>
                    p.{pageIdx + 1} / {pageCount}
                  </span>
                  <button
                    className="ledger-icon-btn"
                    disabled={pageIdx >= pageCount - 1}
                    onClick={() => setPageIdx((i) => Math.min(pageCount - 1, i + 1))}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>

            <div className="visual-matcher-canvas-scroll">
              {pdfBytes ? (
                <div className="visual-matcher-page-wrap">
                  <canvas ref={canvasRef} className="visual-matcher-canvas" />
                  <div className="visual-matcher-spans-layer">
                    {spans.map((sp, i) => (
                      <button
                        key={i}
                        type="button"
                        className="visual-matcher-span-hit"
                        style={{
                          left: `${sp.leftPercent}%`,
                          top: `${sp.topPercent}%`,
                          width: `${sp.widthPercent}%`,
                          height: `${sp.heightPercent}%`,
                        }}
                        title={`Click to fill "${armedField}" with: ${sp.text}`}
                        onClick={() => handleSpanClick(sp.text)}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="visual-matcher-empty">
                  <FileUp size={26} />
                  <p>{t.lgNoPdfLoadedClick} <strong>{t.lgOpenBillSlipPdf}</strong> above.</p>
                </div>
              )}
            </div>

            {lastPickedText && (
              <div className="visual-matcher-picked-bar">
                Last clicked token: <code>{lastPickedText}</code> {t.lgFilled} <strong>{armedField}</strong>
              </div>
            )}
          </div>

          {/* RIGHT PANE: Armed Field Form + Live Formula Breakdown */}
          <div className="visual-matcher-form-pane">
            <div
              className={`visual-matcher-field-row ${armedField === 'entity_id' ? 'armed' : ''}`}
              onClick={() => setArmedField('entity_id')}
            >
              <div className="visual-matcher-field-head">
                <span className="visual-matcher-arm-dot" />
                <strong>
                  {workspace.schema.domain === 'payroll' ? 'Employee' : 'Customer / Vendor'} (entities.csv)
                </strong>
                {armedField === 'entity_id' && <span className="visual-matcher-arm-tag">{t.lgClickPdfToMatch}</span>}
              </div>
              <select
                value={computedDraft.entity_id || ''}
                onChange={(e) => handleFieldChange('entity_id', e.target.value)}
              >
                <option value="">{t.lgUnmatchedEntity}</option>
                {workspace.entities.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.entity_code ? `[${ent.entity_code}] ` : ''}
                    {ent[workspace.schema.entityPrimaryNameKey] || 'Unnamed'}
                  </option>
                ))}
              </select>
            </div>

            {editableCols.map((col) => {
              const isArmed = armedField === col.key;
              return (
                <div
                  key={col.key}
                  className={`visual-matcher-field-row ${isArmed ? 'armed' : ''}`}
                  onClick={() => setArmedField(col.key)}
                >
                  <div className="visual-matcher-field-head">
                    <span className="visual-matcher-arm-dot" />
                    <strong>{col.label}</strong>
                    {isArmed && <span className="visual-matcher-arm-tag">{t.lgClickPdf}</span>}
                  </div>
                  {col.type === 'select' && col.options ? (
                    <select
                      value={computedDraft[col.key] || ''}
                      onChange={(e) => handleFieldChange(col.key, e.target.value)}
                    >
                      {col.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={col.type === 'date' ? 'date' : 'text'}
                      value={computedDraft[col.key] || ''}
                      onChange={(e) => handleFieldChange(col.key, e.target.value)}
                    />
                  )}
                </div>
              );
            })}

            {/* Live Computed Formula Summary */}
            <div className="visual-matcher-formula-summary">
              <div className="ledger-section-label">{t.lgLiveComputedFormulas}</div>
              {workspace.schema.ledgerColumns
                .filter((c) => c.type === 'formula')
                .map((c) => (
                  <div
                    key={c.key}
                    className={`visual-matcher-formula-line ${
                      c.key === workspace.schema.ledgerTotalKey ? 'total' : ''
                    }`}
                  >
                    <span>{c.label}</span>
                    <strong>
                      {workspace.schema.currencySymbol}
                      {computedDraft[c.key] || '0.00'}
                    </strong>
                  </div>
                ))}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-secondary-sm" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary-sm" onClick={() => void handleCommit()}>
            <CheckCircle2 size={14} /> Save Row &amp; Link PDF to ledger.csv
          </button>
        </div>
      </div>
    </div>
  );
};
