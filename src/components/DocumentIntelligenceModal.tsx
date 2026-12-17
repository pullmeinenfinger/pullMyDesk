import React, { useEffect, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  BrainCircuit,
  Calendar,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SUPPORTED_OCR_LANGUAGES } from '../services/ocrEngine';
import {
  answerQuestionWithBm25,
  exportBriefToMarkdown,
  exportParsedInvoiceCsvBytes,
  exportParsedInvoiceXlsxBytes,
  extractDocumentPagesText,
  generateOfflineDocumentBrief,
  parseInvoiceOrReceiptFromPages,
  type DocumentBriefResult,
  type DocumentQaAnswer,
  type ExtractedPageText,
  type ParsedInvoiceLineItem,
  type ParsedInvoiceRecord,
} from '../services/documentIntelligenceEngine';
import { useUiPreferences } from '../i18n/I18nContext';
import type { formatI18n, UiDictionary } from '../i18n/translations';

export type DocIntelTab = 'brief' | 'qa' | 'invoice';

interface DocumentIntelligenceModalProps {
  isOpen: boolean;
  initialTab?: DocIntelTab;
  fileName: string;
  pdfProxy: PDFDocumentProxy | null;
  docRevision: number;
  hasScannedPages: boolean;
  onClose: () => void;
  onJumpToPage: (pageIndex: number) => void;
  onToast: (msg: string) => void;
}

function triggerFileDownload(bytes: Uint8Array, outName: string, mime: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = outName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function getIntelOcrLanguageLabel(code: string, fallback: string, t: UiDictionary): string {
  switch (code) {
    case 'eng':
      return t.intelOcrLangEng;
    case 'tur':
      return t.intelOcrLangTur;
    case 'deu':
      return t.intelOcrLangDeu;
    case 'fra':
      return t.intelOcrLangFra;
    case 'spa':
      return t.intelOcrLangSpa;
    case 'ita':
      return t.intelOcrLangIta;
    case 'por':
      return t.intelOcrLangPor;
    case 'nld':
      return t.intelOcrLangNld;
    case 'pol':
      return t.intelOcrLangPol;
    case 'ces':
      return t.intelOcrLangCes;
    case 'rus':
      return t.intelOcrLangRus;
    case 'ukr':
      return t.intelOcrLangUkr;
    case 'ell':
      return t.intelOcrLangEll;
    case 'ara':
      return t.intelOcrLangAra;
    case 'jpn':
      return t.intelOcrLangJpn;
    case 'chi_sim':
      return t.intelOcrLangChiSim;
    case 'eng+tur':
      return t.intelOcrLangEngTur;
    case 'eng+deu':
      return t.intelOcrLangEngDeu;
    case 'eng+tur+deu':
      return t.intelOcrLangEngTurDeu;
    default:
      return fallback;
  }
}

function formatIntelProgress(msg: string, t: UiDictionary, fmt: typeof formatI18n): string {
  const readMatch = msg.match(/^Reading page (\d+) of (\d+)…$/);
  if (readMatch) {
    return fmt(t.intelProgressReading, { page: readMatch[1], total: readMatch[2] });
  }
  const ocrMatch = msg.match(/^Running local WASM OCR on scanned page (\d+)…$/);
  if (ocrMatch) {
    return fmt(t.intelProgressOcr, { page: ocrMatch[1] });
  }
  return msg;
}

function getObligationTagLabel(tag: string | undefined, t: UiDictionary): string {
  switch (tag) {
    case 'Payment':
      return t.intelTagPayment;
    case 'Termination':
      return t.intelTagTermination;
    case 'Confidentiality':
      return t.intelTagConfidentiality;
    case 'Liability / Warranty':
      return t.intelTagLiability;
    case 'Obligation':
      return t.intelTagObligation;
    default:
      return tag ?? '';
  }
}

function formatQaSynthesizedLead(
  ans: DocumentQaAnswer,
  t: UiDictionary,
  fmt: typeof formatI18n
): string {
  if (ans.citations.length === 0) {
    if (ans.synthesizedLead.startsWith('Enter a question')) {
      return t.intelQaLeadEmptyQuery;
    }
    if (ans.synthesizedLead.startsWith('No matching clauses')) {
      return fmt(t.intelQaLeadNoMatch, { query: ans.query });
    }
    return ans.synthesizedLead;
  }
  if (ans.citations.length === 1) {
    return fmt(t.intelQaLeadSingle, {
      page: ans.citations[0].pageNumber,
      text: ans.citations[0].text,
    });
  }
  return fmt(t.intelQaLeadMulti, {
    page: ans.citations[0].pageNumber,
    count: ans.citations.length,
    text: ans.citations[0].text,
  });
}

function getInvoiceNotesLabel(notes: string, t: UiDictionary): string {
  if (notes === 'Extracted via local WASM OCR') return t.intelInvoiceSourceOcr;
  if (notes === 'Extracted from digital PDF text') return t.intelInvoiceSourceDigital;
  return notes;
}

export const DocumentIntelligenceModal: React.FC<DocumentIntelligenceModalProps> = ({
  isOpen,
  initialTab = 'brief',
  fileName,
  pdfProxy,
  docRevision,
  hasScannedPages,
  onClose,
  onJumpToPage,
  onToast,
}) => {
  const { t, fmt, locale } = useUiPreferences();
  const quickQaPrompts = [
    t.intelQuickQaPayment,
    t.intelQuickQaTotal,
    t.intelQuickQaTermination,
    t.intelQuickQaConfidentiality,
  ];
  const [tab, setTab] = useState<DocIntelTab>(initialTab);
  const [autoOcr, setAutoOcr] = useState<boolean>(false);
  const [ocrLang, setOcrLang] = useState<string>('eng');
  const [busyMsg, setBusyMsg] = useState<string>('');
  const [pagesText, setPagesText] = useState<ExtractedPageText[]>([]);
  const [brief, setBrief] = useState<DocumentBriefResult | null>(null);
  const [invoice, setInvoice] = useState<ParsedInvoiceRecord | null>(null);
  const [csvDelimiter, setCsvDelimiter] = useState<',' | ';'>(',');

  // Q&A state
  const [qaQuery, setQaQuery] = useState<string>('');
  const [qaHistory, setQaHistory] = useState<DocumentQaAnswer[]>([]);

  const runAnalysis = async (useOcr: boolean, lang: string) => {
    if (!pdfProxy) return;
    setBusyMsg(t.intelBusyIndexing);
    try {
      const extracted = await extractDocumentPagesText(pdfProxy, {
        autoOcrScanned: useOcr,
        ocrLanguage: lang,
        onProgress: (m) => setBusyMsg(formatIntelProgress(m, t, fmt)),
      });
      setPagesText(extracted);
      setBrief(generateOfflineDocumentBrief(extracted));
      setInvoice(parseInvoiceOrReceiptFromPages(extracted, fileName));
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.intelErrAnalysisFailed);
    } finally {
      setBusyMsg('');
    }
  };

  useEffect(() => {
    if (!isOpen || !pdfProxy) return;
    setTab(initialTab);
    setQaHistory([]);
    setQaQuery('');
    runAnalysis(false, ocrLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, docRevision, initialTab]);

  if (!isOpen) return null;

  const baseSlug = fileName.replace(/\.pdf$/i, '') || 'Document';

  const handleAskQuestion = (overrideQ?: string) => {
    const q = (overrideQ ?? qaQuery).trim();
    if (!q || pagesText.length === 0) return;
    const ans = answerQuestionWithBm25(pagesText, q);
    setQaHistory((prev) => [ans, ...prev.slice(0, 9)]);
    if (!overrideQ) setQaQuery('');
  };

  const patchInvoice = (patch: Partial<ParsedInvoiceRecord>) => {
    setInvoice((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const patchLineItem = (id: string, patch: Partial<ParsedInvoiceLineItem>) => {
    setInvoice((prev) =>
      prev
        ? {
            ...prev,
            lineItems: prev.lineItems.map((it) => (it.id === id ? { ...it, ...patch } : it)),
          }
        : prev
    );
  };

  const jumpAndClose = (pageIndex: number) => {
    onJumpToPage(pageIndex);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="layout-studio-modal intel-studio-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge intel-accent">
              <BrainCircuit size={18} />
            </div>
            <div>
              <h3>{t.intelModalTitle}</h3>
              <span className="compress-sub">{t.intelModalSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t.intelCloseBtn}
            title={t.intelCloseBtn}
          >
            <X size={18} />
          </button>
        </div>

        {/* Sub-Control Bar (OCR Toggle + Re-Index) */}
        <div className="intel-top-strip">
          <div className="intel-stats-pills">
            {brief ? (
              <>
                <span className="intel-stat-chip">
                  {fmt(t.intelStatPages, { count: brief.pageCount })}
                </span>
                <span className="intel-stat-chip">
                  {fmt(t.intelStatWords, { count: brief.wordCount.toLocaleString(locale) })}
                </span>
                <span className="intel-stat-chip">
                  {fmt(t.intelStatReadMin, { min: brief.estimatedReadMinutes })}
                </span>
              </>
            ) : (
              <span className="intel-stat-chip">{t.intelStatusReady}</span>
            )}
            {hasScannedPages && !autoOcr && (
              <span className="intel-stat-chip warn">{t.intelScannedWarning}</span>
            )}
          </div>

          <div className="intel-ocr-controls">
            <label className="perm-check-item">
              <input
                type="checkbox"
                checked={autoOcr}
                onChange={(e) => setAutoOcr(e.target.checked)}
              />
              <span>{t.intelAutoOcrLabel}</span>
            </label>
            {autoOcr && (
              <select
                className="measure-unit-select"
                value={ocrLang}
                onChange={(e) => setOcrLang(e.target.value)}
              >
                {SUPPORTED_OCR_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {getIntelOcrLanguageLabel(l.code, l.label, t)}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={Boolean(busyMsg)}
              onClick={() => runAnalysis(autoOcr, ocrLang)}
            >
              <RefreshCw size={12} />
              <span>{busyMsg ? t.intelBtnAnalyzing : t.intelBtnReanalyze}</span>
            </button>
          </div>
        </div>

        {/* 3-Tab Switcher */}
        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${tab === 'brief' ? 'active' : ''}`}
            onClick={() => setTab('brief')}
          >
            <Sparkles size={15} />
            <span>{t.intelTabBrief}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'qa' ? 'active' : ''}`}
            onClick={() => setTab('qa')}
          >
            <Search size={15} />
            <span>{t.intelTabQa}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'invoice' ? 'active' : ''}`}
            onClick={() => setTab('invoice')}
          >
            <Receipt size={15} />
            <span>{t.intelTabInvoice}</span>
          </button>
        </div>

        {busyMsg && (
          <div className="sketch-busy-banner" style={{ borderRadius: 8 }}>
            <Sparkles size={14} />
            <span>{busyMsg}</span>
          </div>
        )}

        {/* ============================================================
            TAB 1: OFFLINE EXECUTIVE BRIEF & OBLIGATIONS (TEXTRANK)
           ============================================================ */}
        {tab === 'brief' && brief && (
          <div className="intel-scroll-body">
            <div className="intel-brief-grid">
              {/* Left: Executive Summary & Obligations */}
              <div className="intel-col">
                <div className="intel-card">
                  <div className="intel-card-head">
                    <strong>
                      <FileText size={14} /> {t.intelBriefSummaryHeading}
                    </strong>
                    <span className="intel-card-sub">{t.intelBriefJumpHint}</span>
                  </div>
                  {brief.summaryPoints.length === 0 ? (
                    <p className="intel-muted">{t.intelBriefEmptySummary}</p>
                  ) : (
                    <ul className="intel-summary-list">
                      {brief.summaryPoints.map((pt, idx) => (
                        <li key={idx}>
                          <span>{pt.text}</span>
                          <button
                            type="button"
                            className="intel-cite-pill"
                            onClick={() => jumpAndClose(pt.pageIndex)}
                          >
                            {fmt(t.intelPageShort, { page: pt.pageNumber })} ↗
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {brief.obligations.length > 0 && (
                  <div className="intel-card">
                    <div className="intel-card-head">
                      <strong>
                        {fmt(t.intelObligationsHeading, { count: brief.obligations.length })}
                      </strong>
                    </div>
                    <div className="intel-clauses-list">
                      {brief.obligations.map((ob, idx) => (
                        <div key={idx} className="intel-clause-row">
                          <span className="intel-clause-tag">
                            {getObligationTagLabel(ob.tag, t)}
                          </span>
                          <p>{ob.text}</p>
                          <button
                            type="button"
                            className="intel-cite-pill"
                            onClick={() => jumpAndClose(ob.pageIndex)}
                          >
                            {fmt(t.intelPageShort, { page: ob.pageNumber })} ↗
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Top Keywords, Key Amounts & Key Dates */}
              <div className="intel-col">
                {brief.topKeywords.length > 0 && (
                  <div className="intel-card">
                    <div className="intel-card-head">
                      <strong>{t.intelKeywordsHeading}</strong>
                    </div>
                    <div className="intel-kw-cloud">
                      {brief.topKeywords.map((kw) => (
                        <button
                          key={kw.word}
                          type="button"
                          className="intel-kw-chip"
                          onClick={() => {
                            setTab('qa');
                            handleAskQuestion(kw.word);
                          }}
                        >
                          {kw.word} <span>{kw.count}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="intel-card">
                  <div className="intel-card-head">
                    <strong>
                      {fmt(t.intelAmountsHeading, { count: brief.keyAmounts.length })}
                    </strong>
                  </div>
                  {brief.keyAmounts.length === 0 ? (
                    <p className="intel-muted">{t.intelAmountsEmpty}</p>
                  ) : (
                    <div className="intel-mini-rows">
                      {brief.keyAmounts.map((a, idx) => (
                        <div key={idx} className="intel-mini-row">
                          <strong className="intel-money">{a.amount}</strong>
                          <span className="intel-mini-ctx">{a.context}</span>
                          <button
                            type="button"
                            className="intel-cite-pill"
                            onClick={() => jumpAndClose(a.pageIndex)}
                          >
                            {fmt(t.intelPageShort, { page: a.pageNumber })}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="intel-card">
                  <div className="intel-card-head">
                    <strong>
                      <Calendar size={13} />{' '}
                      {fmt(t.intelDatesHeading, { count: brief.keyDates.length })}
                    </strong>
                  </div>
                  {brief.keyDates.length === 0 ? (
                    <p className="intel-muted">{t.intelDatesEmpty}</p>
                  ) : (
                    <div className="intel-mini-rows">
                      {brief.keyDates.map((d, idx) => (
                        <div key={idx} className="intel-mini-row">
                          <strong className="intel-date">{d.date}</strong>
                          <span className="intel-mini-ctx">{d.context}</span>
                          <button
                            type="button"
                            className="intel-cite-pill"
                            onClick={() => jumpAndClose(d.pageIndex)}
                          >
                            {fmt(t.intelPageShort, { page: d.pageNumber })}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {brief.contacts.length > 0 && (
                  <div className="intel-card">
                    <div className="intel-card-head">
                      <strong>{t.intelContactsHeading}</strong>
                    </div>
                    <div className="intel-kw-cloud">
                      {brief.contacts.map((c) => (
                        <span key={c} className="intel-stat-chip">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: ASK DOCUMENT (OKAPI BM25 CITATION Q&A)
           ============================================================ */}
        {tab === 'qa' && (
          <div className="intel-scroll-body">
            <div className="intel-qa-bar">
              <Search size={16} className="muted-icon" />
              <input
                type="text"
                className="intel-qa-input"
                placeholder={t.intelQaPlaceholder}
                value={qaQuery}
                onChange={(e) => setQaQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAskQuestion();
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!qaQuery.trim() || pagesText.length === 0}
                onClick={() => handleAskQuestion()}
              >
                {t.intelQaSubmitBtn}
              </button>
            </div>

            <div className="intel-qa-prompts">
              {quickQaPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="print-mini-pill"
                  onClick={() => handleAskQuestion(q)}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="intel-qa-results">
              {qaHistory.length === 0 ? (
                <div className="intel-empty-box">{t.intelQaEmptyState}</div>
              ) : (
                qaHistory.map((ans, hIdx) => (
                  <div key={hIdx} className="intel-qa-card">
                    <div className="intel-qa-q">
                      {fmt(t.intelQaQuestionPrefix, { query: ans.query })}
                    </div>
                    <div className="intel-qa-lead">{formatQaSynthesizedLead(ans, t, fmt)}</div>
                    {ans.citations.length > 0 && (
                      <div className="intel-citations-stack">
                        {ans.citations.map((cit, cIdx) => (
                          <div key={cIdx} className="intel-citation-item">
                            <div className="intel-cit-head">
                              <button
                                type="button"
                                className="intel-cite-pill"
                                onClick={() => jumpAndClose(cit.pageIndex)}
                              >
                                <ExternalLink size={11} />{' '}
                                {fmt(t.intelCitationPage, { page: cit.pageNumber })}
                              </button>
                              <span className="intel-cit-terms">
                                {fmt(t.intelMatchedTerms, {
                                  terms: cit.matchedTerms.join(', '),
                                })}
                              </span>
                            </div>
                            <p>{cit.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: SMART INVOICE & RECEIPT PARSER -> CSV / XLSX
           ============================================================ */}
        {tab === 'invoice' && invoice && (
          <div className="intel-scroll-body">
            <div className="intel-invoice-header-bar">
              <div>
                <strong>{t.intelInvoiceHeading}</strong>
                <span className="intel-card-sub" style={{ marginLeft: 8 }}>
                  {getInvoiceNotesLabel(invoice.notes, t)} • {t.intelInvoiceReviewHint}
                </span>
              </div>
              <span className="intel-conf-badge">
                {fmt(t.intelInvoiceConfidence, { score: invoice.confidenceScore })}
              </span>
            </div>

            <div className="intel-invoice-form">
              <label className="print-field">
                <span>{t.intelFieldVendor}</span>
                <input
                  type="text"
                  value={invoice.vendorName}
                  onChange={(e) => patchInvoice({ vendorName: e.target.value })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldCustomer}</span>
                <input
                  type="text"
                  value={invoice.customerName}
                  onChange={(e) => patchInvoice({ customerName: e.target.value })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldInvoiceNo}</span>
                <input
                  type="text"
                  value={invoice.invoiceNumber}
                  onChange={(e) => patchInvoice({ invoiceNumber: e.target.value })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldTaxId}</span>
                <input
                  type="text"
                  value={invoice.taxId}
                  onChange={(e) => patchInvoice({ taxId: e.target.value })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldInvoiceDate}</span>
                <input
                  type="text"
                  value={invoice.invoiceDate}
                  onChange={(e) => patchInvoice({ invoiceDate: e.target.value })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldDueDate}</span>
                <input
                  type="text"
                  value={invoice.dueDate}
                  onChange={(e) => patchInvoice({ dueDate: e.target.value })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldIban}</span>
                <input
                  type="text"
                  value={invoice.iban}
                  onChange={(e) => patchInvoice({ iban: e.target.value })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldCurrency}</span>
                <select
                  value={invoice.currency}
                  onChange={(e) => patchInvoice({ currency: e.target.value })}
                >
                  {['USD', 'EUR', 'TRY', 'GBP', 'CHF', 'CAD'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="intel-totals-grid">
              <label className="print-field">
                <span>{t.intelFieldSubtotal}</span>
                <input
                  type="number"
                  step="0.01"
                  value={invoice.subtotal}
                  onChange={(e) => patchInvoice({ subtotal: parseFloat(e.target.value) || 0 })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldTaxRate}</span>
                <input
                  type="number"
                  step="0.1"
                  value={invoice.taxRatePercent}
                  onChange={(e) => patchInvoice({ taxRatePercent: parseFloat(e.target.value) || 0 })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldTaxAmount}</span>
                <input
                  type="number"
                  step="0.01"
                  value={invoice.taxAmount}
                  onChange={(e) => patchInvoice({ taxAmount: parseFloat(e.target.value) || 0 })}
                />
              </label>
              <label className="print-field">
                <span>{t.intelFieldWithholding}</span>
                <input
                  type="number"
                  step="0.01"
                  value={invoice.withholdingAmount}
                  onChange={(e) =>
                    patchInvoice({ withholdingAmount: parseFloat(e.target.value) || 0 })
                  }
                />
              </label>
              <label className="print-field total-highlight">
                <span>{fmt(t.intelFieldGrandTotal, { currency: invoice.currency })}</span>
                <input
                  type="number"
                  step="0.01"
                  value={invoice.grandTotal}
                  onChange={(e) => patchInvoice({ grandTotal: parseFloat(e.target.value) || 0 })}
                />
              </label>
            </div>

            {/* Editable Line Items */}
            <div className="intel-card" style={{ marginTop: 10 }}>
              <div className="intel-card-head">
                <strong>
                  {fmt(t.intelLineItemsHeading, { count: invoice.lineItems.length })}
                </strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() =>
                    patchInvoice({
                      lineItems: [
                        ...invoice.lineItems,
                        {
                          id: crypto.randomUUID(),
                          description: t.intelLineItemDefaultDesc,
                          quantity: 1,
                          unitPrice: 0,
                          taxPercent: invoice.taxRatePercent,
                          lineTotal: 0,
                        },
                      ],
                    })
                  }
                >
                  <Plus size={12} /> {t.intelBtnAddRow}
                </button>
              </div>

              {invoice.lineItems.length === 0 ? (
                <p className="intel-muted">{t.intelLineItemsEmpty}</p>
              ) : (
                <div className="intel-lines-table-wrap">
                  <table className="intel-lines-table">
                    <thead>
                      <tr>
                        <th>{t.intelColDesc}</th>
                        <th style={{ width: 68 }}>{t.intelColQty}</th>
                        <th style={{ width: 96 }}>{t.intelColUnitPrice}</th>
                        <th style={{ width: 72 }}>{t.intelColTaxPct}</th>
                        <th style={{ width: 98 }}>{t.intelColLineTotal}</th>
                        <th style={{ width: 32 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {invoice.lineItems.map((li) => (
                        <tr key={li.id}>
                          <td>
                            <input
                              type="text"
                              value={li.description}
                              onChange={(e) => patchLineItem(li.id, { description: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="any"
                              value={li.quantity}
                              onChange={(e) => {
                                const q = parseFloat(e.target.value) || 0;
                                patchLineItem(li.id, {
                                  quantity: q,
                                  lineTotal: Math.round(q * li.unitPrice * 100) / 100,
                                });
                              }}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              value={li.unitPrice}
                              onChange={(e) => {
                                const up = parseFloat(e.target.value) || 0;
                                patchLineItem(li.id, {
                                  unitPrice: up,
                                  lineTotal: Math.round(li.quantity * up * 100) / 100,
                                });
                              }}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.1"
                              value={li.taxPercent}
                              onChange={(e) =>
                                patchLineItem(li.id, { taxPercent: parseFloat(e.target.value) || 0 })
                              }
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              value={li.lineTotal}
                              onChange={(e) =>
                                patchLineItem(li.id, { lineTotal: parseFloat(e.target.value) || 0 })
                              }
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="sketch-icon-btn"
                              title={t.intelRemoveRowTitle}
                              aria-label={t.intelRemoveRowTitle}
                              onClick={() =>
                                patchInvoice({
                                  lineItems: invoice.lineItems.filter((x) => x.id !== li.id),
                                })
                              }
                            >
                              <Trash2 size={12} />
                            </button>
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

        {/* Footer Actions */}
        <div className="security-footer-bar">
          {tab === 'invoice' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="compress-sub">{t.intelCsvDelimiterLabel}</span>
              <select
                className="measure-unit-select"
                value={csvDelimiter}
                onChange={(e) => setCsvDelimiter(e.target.value as ',' | ';')}
              >
                <option value=",">{t.intelCsvDelimComma}</option>
                <option value=";">{t.intelCsvDelimSemicolon}</option>
              </select>
            </div>
          ) : (
            <span className="compress-sub">{t.intelFooterPrivacy}</span>
          )}

          <div className="security-footer-btns">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              {t.intelCloseBtn}
            </button>

            {tab === 'brief' && brief && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(exportBriefToMarkdown(fileName, brief));
                    onToast(t.intelToastCopiedBrief);
                  }}
                >
                  <Copy size={14} /> {t.intelBtnCopyMarkdown}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    const md = exportBriefToMarkdown(fileName, brief);
                    triggerFileDownload(
                      new TextEncoder().encode(md),
                      `${baseSlug}-brief.md`,
                      'text/markdown;charset=utf-8'
                    );
                    onToast(
                      fmt(t.intelToastDownloadedBrief, { file: `${baseSlug}-brief.md` })
                    );
                  }}
                >
                  <Download size={14} /> {t.intelBtnDownloadBrief}
                </button>
              </>
            )}

            {tab === 'invoice' && invoice && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(JSON.stringify(invoice, null, 2));
                    onToast(t.intelToastCopiedInvoiceJson);
                  }}
                >
                  <Copy size={14} /> JSON
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const bytes = exportParsedInvoiceCsvBytes(invoice, csvDelimiter);
                    triggerFileDownload(
                      bytes,
                      `${baseSlug}-invoice.csv`,
                      'text/csv;charset=utf-8'
                    );
                    onToast(
                      fmt(t.intelToastExportedCsv, { file: `${baseSlug}-invoice.csv` })
                    );
                  }}
                >
                  <Download size={14} /> {t.intelBtnExportCsv}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={async () => {
                    const bytes = await exportParsedInvoiceXlsxBytes(invoice);
                    triggerFileDownload(
                      bytes,
                      `${baseSlug}-invoice.xlsx`,
                      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                    );
                    onToast(
                      fmt(t.intelToastExportedXlsx, { file: `${baseSlug}-invoice.xlsx` })
                    );
                  }}
                >
                  <FileSpreadsheet size={14} /> {t.intelBtnExportXlsx}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
