import React, { useEffect, useState } from 'react';
import { useUiPreferences } from '../i18n/I18nContext';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileImage,
  FileInput,
  FileOutput,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FileType2,
  FolderOpen,
  PlusCircle,
  Presentation,
  ScanText,
  Sparkles,
  Table,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ConvertPageScope,
  ConvertTargetFormat,
  ImportMarginPreset,
  ImportPageSizePreset,
  PdfConvertOptions,
  PdfConvertOutput,
  XToPdfInputItem,
  XToPdfOptions,
  XToPdfOutput,
} from '../types/pdf';
import { convertPdfToFormat, type ConvertProgress } from '../services/convertEngine';
import {
  SUPPORTED_X_TO_PDF_ACCEPT,
  convertFilesToPdf,
  getFileExt,
  isSupportedImportFile,
} from '../services/importToPdfEngine';
import { SUPPORTED_OCR_LANGUAGES } from '../services/ocrEngine';

interface ConvertStudioModalProps {
  isOpen: boolean;
  fileName: string;
  pdfProxy: PDFDocumentProxy | null;
  activePageIndex: number;
  selectedPages: number[];
  hasScannedPages: boolean;
  onClose: () => void;
  onOpenConvertedPdfInWorkspace: (bytes: Uint8Array, name: string) => void;
  onAppendConvertedPdfToWorkspace: (bytes: Uint8Array, name: string) => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const FORMAT_CARDS: {
  id: ConvertTargetFormat;
  title: string;
  ext: string;
  desc: string;
  badge?: string;
  icon: React.FC<{ size?: number; className?: string }>;
}[] = [
  {
    id: 'docx',
    title: 'Microsoft Word',
    ext: '.DOCX',
    desc: 'Editable paragraphs, typography & inline figures',
    badge: 'Popular',
    icon: FileText,
  },
  {
    id: 'pptx',
    title: 'PowerPoint Slides',
    ext: '.PPTX',
    desc: '1 slide per page with editable text boxes & graphics',
    badge: 'Popular',
    icon: Presentation,
  },
  {
    id: 'images',
    title: 'High-DPI Images',
    ext: 'PNG / JPG / WEBP',
    desc: '96–300 DPI page images (single file or .ZIP)',
    badge: 'Popular',
    icon: FileImage,
  },
  {
    id: 'xlsx',
    title: 'Excel Workbook',
    ext: '.XLSX',
    desc: 'Smart row/column tables, 1 sheet per page, real numbers',
    icon: FileSpreadsheet,
  },
  {
    id: 'markdown',
    title: 'Markdown',
    ext: '.MD',
    desc: 'Headings & clean blocks for Notion, Obsidian & AI',
    icon: FileCode2,
  },
  {
    id: 'csv',
    title: 'CSV Data',
    ext: '.CSV',
    desc: 'Comma-separated rows for data pipelines & sheets',
    icon: Table,
  },
  {
    id: 'html',
    title: 'Web Document',
    ext: '.HTML',
    desc: 'Standalone responsive HTML5 with embedded images',
    icon: FileCode2,
  },
  {
    id: 'txt',
    title: 'Plain Text',
    ext: '.TXT',
    desc: 'Clean UTF-8 text extraction across pages',
    icon: FileType2,
  },
];

export const ConvertStudioModal: React.FC<ConvertStudioModalProps> = ({
  isOpen,
  fileName,
  pdfProxy,
  activePageIndex,
  selectedPages,
  hasScannedPages,
  onClose,
  onOpenConvertedPdfInWorkspace,
  onAppendConvertedPdfToWorkspace,
}) => {
  const { t } = useUiPreferences();
  const [direction, setDirection] = useState<'pdf-to-x' | 'x-to-pdf'>('pdf-to-x');

  // PDF -> X state
  const [options, setOptions] = useState<PdfConvertOptions>({
    format: 'docx',
    scope: 'all',
    customRange: '',
    imageFormat: 'png',
    imageDpi: 150,
    imageQuality: 0.9,
    officeMode: 'editable',
    autoOcrScannedPages: false,
    ocrLanguage: 'eng',
  });
  const [output, setOutput] = useState<PdfConvertOutput | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // X -> PDF state
  const [importQueue, setImportQueue] = useState<XToPdfInputItem[]>([]);
  const [importOpts, setImportOpts] = useState<XToPdfOptions>({
    pageSize: 'a4-portrait',
    margin: 'standard',
    mergeIntoSinglePdf: true,
    autoOcrImages: false,
    ocrLanguage: 'eng',
  });
  const [importResult, setImportResult] = useState<XToPdfOutput | null>(null);

  // Shared status
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [progress, setProgress] = useState<ConvertProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setOutput(null);
    setImportResult(null);
    setErrorMsg('');
    setProgress(null);
    if (selectedPages.length > 0) {
      setOptions((prev) => ({ ...prev, scope: 'selected' }));
    } else {
      setOptions((prev) => ({ ...prev, scope: 'all' }));
    }
  }, [isOpen, selectedPages.length]);

  if (!isOpen) return null;

  const triggerDownloadBytes = (bytes: Uint8Array, name: string, mimeType: string) => {
    const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  /* PDF -> X Handler */
  const handleConvertPdfToX = async () => {
    if (!pdfProxy) return;
    setIsConverting(true);
    setErrorMsg('');
    setOutput(null);
    setProgress({ label: 'Preparing local conversion…', ratio: 0.08 });

    try {
      const res = await convertPdfToFormat(
        pdfProxy,
        fileName,
        activePageIndex,
        selectedPages,
        options,
        (p) => setProgress(p)
      );
      setOutput(res);
      setProgress({ label: 'Done!', ratio: 1 });
      triggerDownloadBytes(res.bytes, res.fileName, res.mimeType);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setIsConverting(false);
    }
  };

  const handleCopyPreview = async () => {
    if (!output?.previewText) return;
    const fullText = new TextDecoder().decode(output.bytes);
    await navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  /* X -> PDF Handlers */
  const handleAddImportFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg('');
    setImportResult(null);
    const added: XToPdfInputItem[] = [];
    for (const f of Array.from(fileList)) {
      if (!isSupportedImportFile(f.name)) continue;
      const buf = await f.arrayBuffer();
      added.push({
        id: crypto.randomUUID(),
        name: f.name,
        ext: getFileExt(f.name),
        bytes: new Uint8Array(buf),
      });
    }
    if (added.length === 0) {
      setErrorMsg(
        'Unsupported file type. Supported: DOCX, PPTX, XLSX, CSV, PNG, JPG, WEBP, SVG, MD, HTML, TXT.'
      );
      return;
    }
    setImportQueue((prev) => [...prev, ...added]);
  };

  const moveQueueItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= importQueue.length) return;
    const copy = [...importQueue];
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    setImportResult(null);
    setImportQueue(copy);
  };

  const handleRunXToPdf = async (): Promise<XToPdfOutput | null> => {
    if (importQueue.length === 0) return null;
    setIsConverting(true);
    setErrorMsg('');
    setImportResult(null);
    setProgress({ label: 'Converting files to PDF locally…', ratio: 0.1 });

    try {
      const res = await convertFilesToPdf(importQueue, importOpts, (label, ratio) =>
        setProgress({ label, ratio })
      );
      setImportResult(res);
      setProgress({ label: 'Done!', ratio: 1 });
      return res;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'X-to-PDF conversion failed.');
      return null;
    } finally {
      setIsConverting(false);
    }
  };

  const isOfficeFormat = options.format === 'docx' || options.format === 'pptx';
  const isImageFormat = options.format === 'images';
  const queueHasImages = importQueue.some((i) =>
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'].includes(i.ext)
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="convert-studio-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge convert-accent">
              <ArrowRightLeft size={18} />
            </div>
            <div>
              <h3>{t.vtTwoWayLocalConverter}</h3>
              <span className="compress-sub">
                Convert PDFs to Office/Images/Markdown OR turn Word, PPTX, Excel & Images into PDFs
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Direction Switcher Tabs */}
        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${direction === 'pdf-to-x' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setDirection('pdf-to-x');
            }}
          >
            <FileOutput size={15} />
            <span>{t.vtPdfXExportCurrent}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${direction === 'x-to-pdf' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setDirection('x-to-pdf');
            }}
          >
            <FileInput size={15} />
            <span>{t.vtXPdfWordPptx}</span>
          </button>
        </div>

        {/* ============================================================
            TAB 1: PDF -> X
           ============================================================ */}
        {direction === 'pdf-to-x' && pdfProxy && (
          <>
            <div className="convert-format-grid">
              {FORMAT_CARDS.map((card) => {
                const Icon = card.icon;
                const active = options.format === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    className={`convert-format-card ${active ? 'active' : ''}`}
                    onClick={() => {
                      setOutput(null);
                      setOptions((prev) => ({ ...prev, format: card.id }));
                    }}
                  >
                    <div className="convert-card-top">
                      <div className="convert-card-icon">
                        <Icon size={17} />
                      </div>
                      <span className="convert-ext-pill">{card.ext}</span>
                    </div>
                    <div className="convert-card-title-row">
                      <strong>{card.title}</strong>
                      {card.badge && <span className="convert-pop-tag">{card.badge}</span>}
                    </div>
                    <span className="convert-card-desc">{card.desc}</span>
                  </button>
                );
              })}
            </div>

            <div className="convert-options-panel">
              <div className="convert-options-row">
                <label className="ocr-field">
                  <span>{t.vtPagesToConvert}</span>
                  <select
                    value={options.scope}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, scope: e.target.value as ConvertPageScope }))
                    }
                    className="select-input"
                    disabled={isConverting}
                  >
                    <option value="all">All Pages ({pdfProxy.numPages})</option>
                    <option value="current">Current Page (Page {activePageIndex + 1})</option>
                    {selectedPages.length > 0 && (
                      <option value="selected">Selected Pages ({selectedPages.length})</option>
                    )}
                    <option value="range">{t.vtCustomPageRange}</option>
                  </select>
                </label>

                {options.scope === 'range' && (
                  <label className="ocr-field" style={{ maxWidth: 190 }}>
                    <span>{t.vtPageRange}</span>
                    <input
                      type="text"
                      value={options.customRange}
                      onChange={(e) =>
                        setOptions((prev) => ({ ...prev, customRange: e.target.value }))
                      }
                      placeholder="e.g. 1-3, 5"
                      className="text-input"
                    />
                  </label>
                )}

                {isOfficeFormat && (
                  <label className="ocr-field">
                    <span>{t.vtReconstructionMode}</span>
                    <select
                      value={options.officeMode}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          officeMode: e.target.value as 'editable' | 'visual',
                        }))
                      }
                      className="select-input"
                      disabled={isConverting}
                    >
                      <option value="editable">{t.vtEditableTextFiguresRecommended}</option>
                      <option value="visual">{t.vtExactVisualSnapshotHigh}</option>
                    </select>
                  </label>
                )}

                {isImageFormat && (
                  <>
                    <label className="ocr-field" style={{ maxWidth: 170 }}>
                      <span>{t.vtImageFormat}</span>
                      <select
                        value={options.imageFormat}
                        onChange={(e) =>
                          setOptions((prev) => ({
                            ...prev,
                            imageFormat: e.target.value as 'png' | 'jpeg' | 'webp',
                          }))
                        }
                        className="select-input"
                      >
                        <option value="png">{t.vtPngLossless}</option>
                        <option value="jpeg">{t.vtJpegCompact}</option>
                        <option value="webp">WebP (Modern)</option>
                      </select>
                    </label>

                    <label className="ocr-field" style={{ maxWidth: 185 }}>
                      <span>{t.vtResolution}</span>
                      <select
                        value={options.imageDpi}
                        onChange={(e) =>
                          setOptions((prev) => ({
                            ...prev,
                            imageDpi: Number(e.target.value) as 96 | 150 | 300,
                          }))
                        }
                        className="select-input"
                      >
                        <option value={96}>{t.vt96DpiScreen}</option>
                        <option value={150}>{t.vt150DpiStandard}</option>
                        <option value={300}>{t.vt300DpiPrintHd}</option>
                      </select>
                    </label>
                  </>
                )}
              </div>

              {!isImageFormat && (
                <div className="convert-ocr-row">
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={options.autoOcrScannedPages}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          autoOcrScannedPages: e.target.checked,
                        }))
                      }
                      disabled={isConverting}
                    />
                    <span>
                      <ScanText size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      Auto-OCR flat scanned pages during conversion
                      {hasScannedPages ? ' (Scanned pages detected in this PDF!)' : ''}
                    </span>
                  </label>

                  {options.autoOcrScannedPages && (
                    <select
                      value={options.ocrLanguage}
                      onChange={(e) =>
                        setOptions((prev) => ({ ...prev, ocrLanguage: e.target.value }))
                      }
                      className="mini-select"
                    >
                      {SUPPORTED_OCR_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* ============================================================
            TAB 2: X -> PDF
           ============================================================ */}
        {direction === 'x-to-pdf' && (
          <>
            <div className="x-supported-strip">
              <span className="convert-ext-pill">.DOCX Word</span>
              <span className="convert-ext-pill">.PPTX PowerPoint</span>
              <span className="convert-ext-pill">.XLSX Excel</span>
              <span className="convert-ext-pill">PNG / JPG / WEBP / SVG</span>
              <span className="convert-ext-pill">.CSV / .TSV</span>
              <span className="convert-ext-pill">.MD Markdown</span>
              <span className="convert-ext-pill">.HTML</span>
              <span className="convert-ext-pill">.TXT / .JSON</span>
            </div>

            <div
              className="batch-queue-box"
              style={{ minHeight: 185, maxHeight: 240 }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleAddImportFiles(e.dataTransfer.files);
              }}
            >
              {importQueue.length === 0 ? (
                <label className="ocr-empty-state" style={{ cursor: 'pointer' }}>
                  <FilePlus2 size={30} />
                  <p>
                    Drop Word, PowerPoint, Excel, Images, Markdown, HTML, or CSV files here — or
                    click to browse
                  </p>
                  <span>
                    Queue multiple files in any mix to combine them into a single clean PDF!
                  </span>
                  <input
                    type="file"
                    accept={SUPPORTED_X_TO_PDF_ACCEPT}
                    multiple
                    hidden
                    onChange={(e) => {
                      handleAddImportFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              ) : (
                importQueue.map((item, idx) => (
                  <div key={item.id} className="batch-file-row">
                    <span className="ocr-line-num">{idx + 1}</span>
                    <span className="convert-ext-pill">{item.ext.toUpperCase()}</span>
                    <div className="batch-file-info">
                      <strong className="batch-file-name">{item.name}</strong>
                      <span className="batch-file-sub">{formatSize(item.bytes.byteLength)}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      disabled={idx === 0 || isConverting}
                      onClick={() => moveQueueItem(idx, -1)}
                      title={t.vtMoveEarlier}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      disabled={idx === importQueue.length - 1 || isConverting}
                      onClick={() => moveQueueItem(idx, 1)}
                      title={t.vtMoveLater}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="ocr-line-del"
                      disabled={isConverting}
                      onClick={() => {
                        setImportResult(null);
                        setImportQueue((prev) => prev.filter((x) => x.id !== item.id));
                      }}
                      title={t.vtRemoveFile}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="convert-options-panel">
              <div className="convert-options-row">
                <label className="btn btn-secondary btn-sm">
                  <PlusCircle size={14} />
                  <span>{t.vtAddMoreFiles}</span>
                  <input
                    type="file"
                    accept={SUPPORTED_X_TO_PDF_ACCEPT}
                    multiple
                    hidden
                    disabled={isConverting}
                    onChange={(e) => {
                      handleAddImportFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>

                <label className="ocr-field">
                  <span>{t.vtTargetPageSize}</span>
                  <select
                    value={importOpts.pageSize}
                    onChange={(e) =>
                      setImportOpts((prev) => ({
                        ...prev,
                        pageSize: e.target.value as ImportPageSizePreset,
                      }))
                    }
                    className="select-input"
                  >
                    <option value="a4-portrait">{t.vtA4PortraitStandard}</option>
                    <option value="a4-landscape">{t.vtA4LandscapeWideTables}</option>
                    <option value="letter-portrait">{t.vtUsLetterPortrait}</option>
                    <option value="fit-image">{t.vtExactImageDimensionsZero}</option>
                  </select>
                </label>

                <label className="ocr-field" style={{ maxWidth: 185 }}>
                  <span>{t.vtPageMargins}</span>
                  <select
                    value={importOpts.margin}
                    onChange={(e) =>
                      setImportOpts((prev) => ({
                        ...prev,
                        margin: e.target.value as ImportMarginPreset,
                      }))
                    }
                    className="select-input"
                  >
                    <option value="standard">{t.vtStandard46Pt}</option>
                    <option value="small">{t.vtCompact24Pt}</option>
                    <option value="none">{t.vtFullBleed0Pt}</option>
                  </select>
                </label>
              </div>

              {queueHasImages && (
                <div className="convert-ocr-row">
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={importOpts.autoOcrImages}
                      onChange={(e) =>
                        setImportOpts((prev) => ({ ...prev, autoOcrImages: e.target.checked }))
                      }
                      disabled={isConverting}
                    />
                    <span>
                      <ScanText size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      Auto-OCR imported images so resulting PDF has selectable & searchable text
                    </span>
                  </label>

                  {importOpts.autoOcrImages && (
                    <select
                      value={importOpts.ocrLanguage}
                      onChange={(e) =>
                        setImportOpts((prev) => ({ ...prev, ocrLanguage: e.target.value }))
                      }
                      className="mini-select"
                    >
                      {SUPPORTED_OCR_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* Shared Live Progress */}
        {isConverting && progress && (
          <div className="ocr-progress-wrap">
            <div className="ocr-progress-track">
              <div
                className="ocr-progress-fill"
                style={{ width: `${Math.round(progress.ratio * 100)}%` }}
              />
            </div>
            <span className="ocr-progress-text">{progress.label}</span>
          </div>
        )}

        {errorMsg && <div className="form-error">{errorMsg}</div>}

        {/* PDF -> X Result Box */}
        {direction === 'pdf-to-x' && output && (
          <div className="convert-result-box">
            <div className="convert-result-header">
              <div className="convert-result-meta">
                <CheckCircle2 size={17} className="good-icon" />
                <div>
                  <strong>{output.fileName}</strong>
                  <span>
                    {' '}
                    ({formatSize(output.bytes.byteLength)}) — {output.summary}
                  </span>
                </div>
              </div>
              <div className="ocr-export-btns">
                {output.previewText !== undefined && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleCopyPreview}
                  >
                    <Copy size={13} /> {copied ? 'Copied!' : 'Copy Full Output'}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    triggerDownloadBytes(output.bytes, output.fileName, output.mimeType)
                  }
                >
                  <Download size={13} /> Download Again
                </button>
              </div>
            </div>

            {output.previewText && (
              <pre className="convert-text-preview">{output.previewText}</pre>
            )}
          </div>
        )}

        {/* X -> PDF Result Box */}
        {direction === 'x-to-pdf' && importResult && (
          <div className="convert-result-box">
            <div className="convert-result-header">
              <div className="convert-result-meta">
                <CheckCircle2 size={17} className="good-icon" />
                <div>
                  <strong>{importResult.fileName}</strong>
                  <span>
                    {' '}
                    ({formatSize(importResult.bytes.byteLength)}) — {importResult.summary}
                  </span>
                </div>
              </div>
              <div className="ocr-export-btns">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    triggerDownloadBytes(importResult.bytes, importResult.fileName, 'application/pdf')
                  }
                >
                  <Download size={13} /> Download PDF
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    onAppendConvertedPdfToWorkspace(importResult.bytes, importResult.fileName);
                    onClose();
                  }}
                >
                  <PlusCircle size={13} /> Append to Current PDF
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    onOpenConvertedPdfInWorkspace(importResult.bytes, importResult.fileName);
                    onClose();
                  }}
                >
                  <FolderOpen size={13} /> Open in Editor
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="compress-footer">
          <span className="vault-privacy-note">
            <Sparkles size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            100% local two-way conversion — zero cloud uploads
          </span>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>

            {direction === 'pdf-to-x' ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={isConverting || !pdfProxy}
                onClick={handleConvertPdfToX}
              >
                <ArrowRightLeft size={15} />
                <span>
                  {isConverting
                    ? 'Converting…'
                    : `Convert & Download (${
                        FORMAT_CARDS.find((c) => c.id === options.format)?.ext || ''
                      })`}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={importQueue.length === 0 || isConverting}
                  onClick={async () => {
                    const res = await handleRunXToPdf();
                    if (res) {
                      triggerDownloadBytes(res.bytes, res.fileName, 'application/pdf');
                    }
                  }}
                >
                  <Download size={15} /> Convert & Download PDF
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={importQueue.length === 0 || isConverting}
                  onClick={async () => {
                    const res = await handleRunXToPdf();
                    if (res) {
                      onOpenConvertedPdfInWorkspace(res.bytes, res.fileName);
                      onClose();
                    }
                  }}
                >
                  <FolderOpen size={15} />
                  <span>{isConverting ? 'Converting…' : 'Convert & Open in Editor'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
