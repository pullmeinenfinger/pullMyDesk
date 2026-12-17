import React, { useEffect, useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  BookMarked,
  Copy,
  Download,
  FileText,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PdfBookmarkEntry,
  StickyNoteComment,
  StudyFlashcardItem,
  StudyHighlightItem,
} from '../types/pdf';
import {
  buildAnkiTsvDeck,
  buildMarkdownStudyGuide,
  buildStudyFlashcardsFromDocument,
  extractEmbeddedPdfHighlights,
} from '../services/audioAndStudyEngine';
import { useUiPreferences } from '../i18n/I18nContext';
import type { UiDictionary } from '../i18n/translations';

interface StudyExportModalProps {
  isOpen: boolean;
  fileName: string;
  pdfProxy: PDFDocumentProxy | null;
  sessionHighlights: StudyHighlightItem[];
  stickyNotes: StickyNoteComment[];
  bookmarks: PdfBookmarkEntry[];
  onClose: () => void;
  onBurnHighlightsToPdf?: () => void;
  onToast: (msg: string) => void;
}

function downloadTextFile(content: string, outName: string, mime: string) {
  const bytes = new TextEncoder().encode(content);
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

function getSourceKindLabel(kind: StudyFlashcardItem['sourceKind'], t: UiDictionary): string {
  switch (kind) {
    case 'highlight':
      return t.studySourceHighlight;
    case 'note':
      return t.studySourceNote;
    case 'bookmark':
      return t.studySourceBookmark;
    case 'manual':
      return t.studySourceManual;
    default:
      return kind;
  }
}

export const StudyExportModal: React.FC<StudyExportModalProps> = ({
  isOpen,
  fileName,
  pdfProxy,
  sessionHighlights,
  stickyNotes,
  bookmarks,
  onClose,
  onBurnHighlightsToPdf,
  onToast,
}) => {
  const { t, fmt } = useUiPreferences();
  const [tab, setTab] = useState<'anki' | 'markdown'>('anki');
  const [ankiMode, setAnkiMode] = useState<'basic' | 'cloze'>('basic');
  const [embeddedHighlights, setEmbeddedHighlights] = useState<StudyHighlightItem[]>([]);
  const [cards, setCards] = useState<StudyFlashcardItem[]>([]);
  const [scanning, setScanning] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setScanning(true);

    (async () => {
      const emb = pdfProxy ? await extractEmbeddedPdfHighlights(pdfProxy) : [];
      if (cancelled) return;
      setEmbeddedHighlights(emb);
      const mergedHighlights = [...sessionHighlights, ...emb];
      setCards(buildStudyFlashcardsFromDocument(fileName, mergedHighlights, stickyNotes, bookmarks));
      setScanning(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, pdfProxy, fileName, sessionHighlights, stickyNotes, bookmarks]);

  const allHighlights = useMemo(
    () => [...sessionHighlights, ...embeddedHighlights],
    [sessionHighlights, embeddedHighlights]
  );

  const markdownPreview = useMemo(
    () => buildMarkdownStudyGuide(fileName, allHighlights, stickyNotes, bookmarks, cards),
    [fileName, allHighlights, stickyNotes, bookmarks, cards]
  );

  if (!isOpen) return null;

  const baseSlug = fileName.replace(/\.pdf$/i, '') || 'Study';

  const patchCard = (id: string, patch: Partial<StudyFlashcardItem>) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="layout-studio-modal intel-studio-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge study-accent">
              <BookMarked size={18} />
            </div>
            <div>
              <h3>{t.studyModalTitle}</h3>
              <span className="compress-sub">{t.studyModalSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t.studyCloseBtn}
            title={t.studyCloseBtn}
          >
            <X size={18} />
          </button>
        </div>

        {/* Collected Sources Strip */}
        <div className="intel-top-strip">
          <div className="intel-stats-pills">
            <span className="intel-stat-chip">
              {allHighlights.length === 1
                ? t.studyStatHighlightOne
                : fmt(t.studyStatHighlightsMany, { count: allHighlights.length })}
            </span>
            <span className="intel-stat-chip">
              {stickyNotes.length === 1
                ? t.studyStatNoteOne
                : fmt(t.studyStatNotesMany, { count: stickyNotes.length })}
            </span>
            <span className="intel-stat-chip">
              {bookmarks.length === 1
                ? t.studyStatBookmarkOne
                : fmt(t.studyStatBookmarksMany, { count: bookmarks.length })}
            </span>
            <span className="intel-stat-chip">
              {cards.length === 1
                ? t.studyStatCardOne
                : fmt(t.studyStatCardsMany, { count: cards.length })}
            </span>
          </div>

          {sessionHighlights.length > 0 && onBurnHighlightsToPdf && (
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={onBurnHighlightsToPdf}
              title={t.studyBurnHighlightsTitle}
            >
              <Sparkles size={12} />{' '}
              {fmt(t.studyBurnHighlightsBtn, { count: sessionHighlights.length })}
            </button>
          )}
        </div>

        {/* 2-Tab Switcher */}
        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${tab === 'anki' ? 'active' : ''}`}
            onClick={() => setTab('anki')}
          >
            <Layers size={15} />
            <span>{t.studyTabAnki}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'markdown' ? 'active' : ''}`}
            onClick={() => setTab('markdown')}
          >
            <FileText size={15} />
            <span>{t.studyTabMarkdown}</span>
          </button>
        </div>

        {/* TAB 1: ANKI FLASHCARD DECK */}
        {tab === 'anki' && (
          <div className="intel-scroll-body">
            <div className="intel-invoice-header-bar">
              <div className="print-pill-row">
                <button
                  type="button"
                  className={`print-mini-pill ${ankiMode === 'basic' ? 'active' : ''}`}
                  onClick={() => setAnkiMode('basic')}
                >
                  {t.studyAnkiModeBasic}
                </button>
                <button
                  type="button"
                  className={`print-mini-pill ${ankiMode === 'cloze' ? 'active' : ''}`}
                  onClick={() => setAnkiMode('cloze')}
                >
                  {fmt(t.studyAnkiModeCloze, { syntax: '{{c1::...}}' })}
                </button>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() =>
                  setCards((prev) => [
                    ...prev,
                    {
                      id: crypto.randomUUID(),
                      pageNumber: 1,
                      front: t.studyDefaultFront,
                      back: t.studyDefaultBack,
                      clozeText: fmt(t.studyDefaultClozeText, {
                        syntax: `{{c1::${t.studyDefaultClozeAnswer}}}`,
                      }),
                      tags: `${baseSlug.replace(/[^a-z0-9_-]+/gi, '_')} manual`,
                      sourceKind: 'manual',
                    },
                  ])
                }
              >
                <Plus size={12} /> {t.studyBtnAddCard}
              </button>
            </div>

            {scanning ? (
              <div className="intel-empty-box">{t.studyScanningMsg}</div>
            ) : cards.length === 0 ? (
              <div className="intel-empty-box">{t.studyEmptyAnkiDeck}</div>
            ) : (
              <div className="study-cards-list">
                {cards.map((c, idx) => (
                  <div key={c.id} className="study-card-editor">
                    <div className="study-card-head">
                      <span>
                        {fmt(t.studyCardHeader, {
                          index: idx + 1,
                          page: c.pageNumber,
                          source: getSourceKindLabel(c.sourceKind, t),
                        })}
                      </span>
                      <button
                        type="button"
                        className="sketch-icon-btn"
                        onClick={() => setCards((prev) => prev.filter((x) => x.id !== c.id))}
                        title={t.studyRemoveCardTitle}
                        aria-label={t.studyRemoveCardTitle}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>

                    {ankiMode === 'basic' ? (
                      <div className="study-card-two-col">
                        <label className="print-field">
                          <span>{t.studyLabelFront}</span>
                          <textarea
                            rows={2}
                            className="inspector-textarea"
                            value={c.front}
                            onChange={(e) => patchCard(c.id, { front: e.target.value })}
                          />
                        </label>
                        <label className="print-field">
                          <span>{t.studyLabelBack}</span>
                          <textarea
                            rows={2}
                            className="inspector-textarea"
                            value={c.back}
                            onChange={(e) => patchCard(c.id, { back: e.target.value })}
                          />
                        </label>
                      </div>
                    ) : (
                      <label className="print-field">
                        <span>
                          {fmt(t.studyLabelCloze, {
                            syntax: `{{c1::${t.studyDefaultClozeAnswer}}}`,
                          })}
                        </span>
                        <textarea
                          rows={2}
                          className="inspector-textarea"
                          value={c.clozeText}
                          onChange={(e) => patchCard(c.id, { clozeText: e.target.value })}
                        />
                      </label>
                    )}

                    <label className="print-field">
                      <span>{t.studyLabelTags}</span>
                      <input
                        type="text"
                        value={c.tags}
                        onChange={(e) => patchCard(c.id, { tags: e.target.value })}
                      />
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MARKDOWN STUDY GUIDE */}
        {tab === 'markdown' && (
          <div className="intel-scroll-body">
            <pre className="study-md-preview">{markdownPreview}</pre>
          </div>
        )}

        {/* Footer Actions */}
        <div className="security-footer-bar">
          <span className="compress-sub">{t.studyFooterAnkiHint}</span>
          <div className="security-footer-btns">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              {t.studyCloseBtn}
            </button>
            {tab === 'anki' ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={cards.length === 0}
                  onClick={() => {
                    navigator.clipboard?.writeText(buildAnkiTsvDeck(cards, ankiMode));
                    onToast(
                      fmt(
                        ankiMode === 'basic'
                          ? t.studyToastCopiedBasic
                          : t.studyToastCopiedCloze,
                        { count: cards.length }
                      )
                    );
                  }}
                >
                  <Copy size={14} /> {t.studyBtnCopyTsv}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={cards.length === 0}
                  onClick={() => {
                    const tsv = buildAnkiTsvDeck(cards, ankiMode);
                    const suffix = ankiMode === 'cloze' ? 'anki-cloze' : 'anki-basic';
                    downloadTextFile(
                      tsv,
                      `${baseSlug}-${suffix}.tsv`,
                      'text/tab-separated-values;charset=utf-8'
                    );
                    onToast(
                      fmt(t.studyToastExportedTsv, {
                        count: cards.length,
                        file: `${baseSlug}-${suffix}.tsv`,
                      })
                    );
                  }}
                >
                  <Download size={14} /> {t.studyBtnDownloadTsv}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(markdownPreview);
                    onToast(t.studyToastCopiedMd);
                  }}
                >
                  <Copy size={14} /> {t.studyBtnCopyMd}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    downloadTextFile(
                      markdownPreview,
                      `${baseSlug}-study-guide.md`,
                      'text/markdown;charset=utf-8'
                    );
                    onToast(
                      fmt(t.studyToastDownloadedMd, {
                        file: `${baseSlug}-study-guide.md`,
                      })
                    );
                  }}
                >
                  <Download size={14} /> {t.studyBtnDownloadMd}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
