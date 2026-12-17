import React, { useState } from 'react';
import { useUiPreferences } from '../i18n/I18nContext';
import {
  Archive,
  CheckCircle2,
  Download,
  FilePlus,
  Files,
  FolderOpen,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import type { BatchFileItem, BatchOperationKind } from '../types/pdf';
import {
  buildZipArchive,
  mergeBatchPdfFiles,
  runBatchItemOperation,
} from '../services/batchEngine';
import { SUPPORTED_OCR_LANGUAGES } from '../services/ocrEngine';

interface BatchStudioModalProps {
  isOpen: boolean;
  currentFileName: string;
  currentPdfBytes: Uint8Array | null;
  onClose: () => void;
  onOpenMergedInWorkspace: (bytes: Uint8Array, name: string) => void;
}

function formatKb(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const BatchStudioModal: React.FC<BatchStudioModalProps> = ({
  isOpen,
  currentFileName,
  currentPdfBytes,
  onClose,
  onOpenMergedInWorkspace,
}) => {
  const { t } = useUiPreferences();
  const [items, setItems] = useState<BatchFileItem[]>([]);
  const [operation, setOperation] = useState<BatchOperationKind>('compress-balanced');
  const [ocrLang, setOcrLang] = useState<string>('eng');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [mergedOutput, setMergedOutput] = useState<Uint8Array | null>(null);

  if (!isOpen) return null;

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const added: BatchFileItem[] = [];
    for (const file of Array.from(fileList)) {
      if (!file.name.toLowerCase().endsWith('.pdf')) continue;
      const buf = await file.arrayBuffer();
      added.push({
        id: crypto.randomUUID(),
        name: file.name,
        inputBytes: new Uint8Array(buf),
        outputBytes: null,
        status: 'queued',
        statusDetail: 'Ready',
      });
    }
    setMergedOutput(null);
    setItems((prev) => [...prev, ...added]);
  };

  const handleAddWorkspacePdf = () => {
    if (!currentPdfBytes) return;
    setMergedOutput(null);
    setItems((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: currentFileName,
        inputBytes: currentPdfBytes.slice(),
        outputBytes: null,
        status: 'queued',
        statusDetail: 'Current workspace document',
      },
    ]);
  };

  const handleRunBatch = async () => {
    if (items.length === 0) return;
    setIsProcessing(true);
    setMergedOutput(null);

    try {
      if (operation === 'merge-all') {
        setItems((prev) =>
          prev.map((it) => ({ ...it, status: 'processing', statusDetail: 'Merging pages…' }))
        );
        const merged = await mergeBatchPdfFiles(items);
        setMergedOutput(merged);
        setItems((prev) =>
          prev.map((it) => ({
            ...it,
            status: 'done',
            statusDetail: 'Merged into combined PDF',
          }))
        );
        return;
      }

      for (let i = 0; i < items.length; i++) {
        const current = items[i];
        setItems((prev) =>
          prev.map((it, idx) =>
            idx === i ? { ...it, status: 'processing', statusDetail: 'Processing locally…' } : it
          )
        );
        try {
          const { outputBytes, detail } = await runBatchItemOperation(current, operation, ocrLang);
          setItems((prev) =>
            prev.map((it, idx) =>
              idx === i ? { ...it, outputBytes, status: 'done', statusDetail: detail } : it
            )
          );
        } catch (err) {
          setItems((prev) =>
            prev.map((it, idx) =>
              idx === i
                ? {
                    ...it,
                    status: 'error',
                    statusDetail: err instanceof Error ? err.message : 'Failed',
                  }
                : it
            )
          );
        }
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadBytes = (bytes: Uint8Array, name: string, mime = 'application/pdf') => {
    const blob = new Blob([new Uint8Array(bytes)], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = () => {
    const completed = items.filter((it) => it.outputBytes !== null);
    if (completed.length === 0) return;
    const suffix =
      operation === 'ocr-searchable'
        ? '-ocr.pdf'
        : operation === 'sanitize-metadata'
          ? '-clean.pdf'
          : '-compressed.pdf';
    const archiveBytes = buildZipArchive(
      completed.map((it) => ({
        name: it.name.replace(/\.pdf$/i, '') + suffix,
        bytes: it.outputBytes!,
      }))
    );
    downloadBytes(archiveBytes, 'pullmydesk-batch-output.zip', 'application/zip');
  };

  const completedCount = items.filter((it) => it.outputBytes !== null).length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="batch-studio-modal" onClick={(e) => e.stopPropagation()}>
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge">
              <Files size={18} />
            </div>
            <div>
              <h3>{t.vtBatchMultiPdfPower}</h3>
              <span className="compress-sub">
                Compress, OCR, sanitize metadata, or merge dozens of PDFs 100% locally
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="ocr-config-bar">
          <label className="ocr-field">
            <span>{t.vtBatchPipeline}</span>
            <select
              value={operation}
              onChange={(e) => {
                setOperation(e.target.value as BatchOperationKind);
                setMergedOutput(null);
              }}
              className="select-input"
              disabled={isProcessing}
            >
              <option value="compress-balanced">{t.vtCompressAllBalanced150}</option>
              <option value="compress-extreme">{t.vtCompressAllExtreme85}</option>
              <option value="ocr-searchable">{t.vtLocalOcrAllSearchable}</option>
              <option value="sanitize-metadata">{t.vtPrivacySanitizeStripMetadata}</option>
              <option value="merge-all">{t.vtMergeAllQueuedPdfs}</option>
            </select>
          </label>

          {operation === 'ocr-searchable' && (
            <label className="ocr-field" style={{ maxWidth: 210 }}>
              <span>{t.vtOcrLanguage}</span>
              <select
                value={ocrLang}
                onChange={(e) => setOcrLang(e.target.value)}
                className="select-input"
                disabled={isProcessing}
              >
                {SUPPORTED_OCR_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="btn btn-secondary">
            <FilePlus size={15} />
            <span>{t.vtAddPdfFiles}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              multiple
              hidden
              disabled={isProcessing}
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
          </label>

          {currentPdfBytes && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={isProcessing}
              onClick={handleAddWorkspacePdf}
            >
              + Add Current PDF
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary"
            disabled={items.length === 0 || isProcessing}
            onClick={handleRunBatch}
          >
            <Play size={15} />
            <span>{isProcessing ? 'Processing…' : `Run on ${items.length} File(s)`}</span>
          </button>
        </div>

        {/* Queue List */}
        <div
          className="batch-queue-box"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFilesSelected(e.dataTransfer.files);
          }}
        >
          {items.length === 0 ? (
            <div className="ocr-empty-state">
              <Files size={32} />
              <p>{t.vtDropMultiplePdfFiles}</p>
              <span>{t.vtAllFilesStayIn}</span>
            </div>
          ) : (
            items.map((item, idx) => (
              <div key={item.id} className="batch-file-row">
                <span className="ocr-line-num">{idx + 1}</span>
                <div className="batch-file-info">
                  <strong className="batch-file-name">{item.name}</strong>
                  <span className="batch-file-sub">
                    Input: {formatKb(item.inputBytes.byteLength)} • {item.statusDetail}
                  </span>
                </div>

                {item.status === 'done' && <CheckCircle2 size={16} className="good-icon" />}

                {item.outputBytes && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      downloadBytes(
                        item.outputBytes!,
                        item.name.replace(/\.pdf$/i, '') + '-processed.pdf'
                      )
                    }
                  >
                    <Download size={13} /> Save
                  </button>
                )}

                <button
                  type="button"
                  className="ocr-line-del"
                  disabled={isProcessing}
                  onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                  title={t.vtRemoveFromQueue}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="compress-footer">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={items.length === 0 || isProcessing}
            onClick={() => {
              setItems([]);
              setMergedOutput(null);
            }}
          >
            Clear Queue
          </button>

          <div className="modal-actions">
            {mergedOutput && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => downloadBytes(mergedOutput, 'merged-batch.pdf')}
                >
                  <Download size={15} /> Download Merged ({formatKb(mergedOutput.byteLength)})
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    onOpenMergedInWorkspace(mergedOutput, 'Merged-Batch.pdf');
                    onClose();
                  }}
                >
                  <FolderOpen size={15} /> Open Merged in Workspace
                </button>
              </>
            )}

            {completedCount > 0 && !mergedOutput && (
              <button type="button" className="btn btn-primary" onClick={handleDownloadZip}>
                <Archive size={15} /> Download All as .ZIP ({completedCount})
              </button>
            )}

            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
