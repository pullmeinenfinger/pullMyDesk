import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileType,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type {
  FontVaultPreferences,
  UnicodeScriptCoverageBadge,
  VaultFontEntry,
} from '../types/pdf';
import {
  deleteVaultFont,
  ensureVaultFontBytes,
  importFontFileToVault,
} from '../services/fontVaultEngine';
import { useUiPreferences } from '../i18n/I18nContext';

interface FontVaultModalProps {
  isOpen: boolean;
  fonts: VaultFontEntry[];
  prefs: FontVaultPreferences;
  onClose: () => void;
  onFontsChanged: (nextFonts: VaultFontEntry[]) => void;
  onPrefsChanged: (nextPrefs: FontVaultPreferences) => void;
  onToast: (msg: string) => void;
}

const SCRIPT_BADGE_LABELS: Record<UnicodeScriptCoverageBadge, string> = {
  latin: 'Latin / DE',
  turkish: 'TR (ğşİı)',
  'central-eu': 'PL / CZ',
  greek: 'Ελληνικά',
  cyrillic: 'Кириллица',
  arabic: 'العربية',
  cjk: 'CJK',
  currency: '€ ₺ £',
};

const TESTER_PRESETS: Array<{ id: string; staticLabel?: string; text: string }> = [
  {
    id: 'tr',
    staticLabel: 'Türkçe',
    text: 'İstanbul Şişli · Pijamalı hasta yağız şoföre çabucak güvendi · ₺12.450,00',
  },
  {
    id: 'de',
    staticLabel: 'Deutsch',
    text: 'München Straße · Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich · €2.890',
  },
  {
    id: 'el-cy',
    staticLabel: 'Ελληνικά / Кир',
    text: 'Ελληνικό Δελτίο ΩΔΣ · Официальный документ ЖДЯ · €950',
  },
  {
    id: 'invoice',
    text: 'INV-2026-0418 · Total: €4,920.50 / ₺184.200 · 100% Vector CIDFont',
  },
];

function formatKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const FontVaultModal: React.FC<FontVaultModalProps> = ({
  isOpen,
  fonts,
  prefs,
  onClose,
  onFontsChanged,
  onPrefsChanged,
  onToast,
}) => {
  const { t, fmt, locale } = useUiPreferences();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewText, setPreviewText] = useState(TESTER_PRESETS[0].text);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [loadedFontIds, setLoadedFontIds] = useState<Record<string, boolean>>({});
  const [importError, setImportError] = useState('');

  // Hydrate browser FontFace for all fonts when modal opens so Live Type Tester renders real glyphs
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      for (const f of fonts) {
        const bytes = await ensureVaultFontBytes(f);
        if (!cancelled && bytes) {
          setLoadedFontIds((prev) => (prev[f.id] ? prev : { ...prev, [f.id]: true }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, fonts]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const translateFontImportError = (err: unknown, fileName: string): string => {
    if (!(err instanceof Error)) {
      return fmt(t.fontVaultExtraImportFailed, { fileName });
    }
    const msg = err.message;
    if (msg.includes('too small to be a valid')) {
      return fmt(t.fontVaultExtraErrTooSmall, { fileName });
    }
    if (msg.includes('WOFF/WOFF2')) {
      return fmt(t.fontVaultExtraErrWoff, { fileName });
    }
    if (msg.includes('TrueType Font Collection')) {
      return fmt(t.fontVaultExtraErrTtc, { fileName });
    }
    if (msg.includes('does not have a valid')) {
      return fmt(t.fontVaultExtraErrHeader, { fileName });
    }
    if (msg.includes('missing required SFNT')) {
      return fmt(t.fontVaultExtraErrTables, { fileName });
    }
    if (msg.includes('IndexedDB')) {
      return t.fontVaultExtraErrSaveDb;
    }
    return msg;
  };

  const handleImportFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsImporting(true);
    setImportError('');
    const newlyAdded: VaultFontEntry[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const buf = await file.arrayBuffer();
        const entry = await importFontFileToVault(file.name, new Uint8Array(buf));
        newlyAdded.push(entry);
      } catch (err) {
        errors.push(translateFontImportError(err, file.name));
      }
    }

    if (newlyAdded.length > 0) {
      const nextList = [
        ...fonts.filter((f) => f.source === 'builtin'),
        ...newlyAdded,
        ...fonts.filter((f) => f.source === 'imported'),
      ];
      onFontsChanged(nextList);
      onToast(
        newlyAdded.length === 1
          ? fmt(t.fontVaultExtraImportedOneToast, {
              name: newlyAdded[0].displayName,
              format: newlyAdded[0].format.toUpperCase(),
            })
          : fmt(t.fontVaultExtraImportedManyToast, { count: newlyAdded.length })
      );
    }

    if (errors.length > 0) {
      setImportError(errors.join(' '));
    }
    setIsImporting(false);
  };

  const handleDelete = async (entry: VaultFontEntry) => {
    if (entry.source === 'builtin') return;
    await deleteVaultFont(entry.id);
    const nextFonts = fonts.filter((f) => f.id !== entry.id);
    onFontsChanged(nextFonts);

    const fallbackId = nextFonts[0]?.id ?? null;
    const nextPrefs: FontVaultPreferences = {
      ...prefs,
      defaultDirectEditFontId:
        prefs.defaultDirectEditFontId === entry.id ? fallbackId : prefs.defaultDirectEditFontId,
      defaultFormFontId:
        prefs.defaultFormFontId === entry.id ? fallbackId : prefs.defaultFormFontId,
    };
    onPrefsChanged(nextPrefs);
    onToast(fmt(t.fontVaultExtraRemovedToast, { name: entry.displayName }));
  };

  const handleExportFont = async (entry: VaultFontEntry) => {
    const bytes = await ensureVaultFontBytes(entry);
    if (!bytes) {
      onToast(t.fontVaultExtraDownloadUnavailableToast);
      return;
    }
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = entry.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card font-vault-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t.fontVaultTitle}
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".ttf,.otf,font/ttf,font/otf,application/x-font-ttf,application/x-font-opentype"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleImportFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />

        <div className="modal-header">
          <div className="font-vault-title-block">
            <div className="font-vault-icon-badge">
              <FileType size={18} />
            </div>
            <div>
              <h3>{t.fontVaultTitle}</h3>
              <p className="font-vault-subtitle">{t.fontVaultSubtitle}</p>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} title={t.fontVaultExtraCloseTitle}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body font-vault-body">
          {/* Import Dropzone + Auto-Unicode Switch */}
          <div
            className={`font-vault-dropzone ${isDragging ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void handleImportFiles(e.dataTransfer.files);
              }
            }}
          >
            <div className="font-vault-drop-info">
              <Upload size={18} />
              <span>{t.fontVaultDropHint}</span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} />
              <span>{isImporting ? t.fontVaultExtraImporting : t.fontVaultImportBtn}</span>
            </button>
          </div>

          {importError && <div className="font-vault-error">{importError}</div>}

          <label className="font-vault-auto-toggle">
            <input
              type="checkbox"
              checked={prefs.autoUnicodeFallback}
              onChange={(e) =>
                onPrefsChanged({ ...prefs, autoUnicodeFallback: e.target.checked })
              }
            />
            <Sparkles size={14} />
            <span>{t.fontVaultAutoUnicode}</span>
          </label>

          {/* Interactive Multi-Script Live Type Tester */}
          <div className="font-vault-tester">
            <div className="font-vault-tester-head">
              <span className="font-vault-tester-label">
                <Type size={13} />
                <span>{t.fontVaultTesterLabel}</span>
              </span>
              <div className="font-vault-tester-presets">
                {TESTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`btn btn-ghost btn-xs ${
                      previewText === preset.text ? 'active-text-layer' : ''
                    }`}
                    onClick={() => setPreviewText(preset.text)}
                  >
                    {preset.staticLabel ?? t.fontVaultExtraPresetInvoice}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              className="text-input font-vault-tester-input"
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              placeholder={t.fontVaultExtraTesterPlaceholder}
            />
          </div>

          {/* Font Cards List */}
          <div className="font-vault-list">
            {fonts.map((font) => {
              const isEditDefault = prefs.defaultDirectEditFontId === font.id;
              const isFormDefault = prefs.defaultFormFontId === font.id;
              const isLoaded = Boolean(loadedFontIds[font.id] || font.bytes);

              return (
                <div
                  key={font.id}
                  className={`font-vault-card ${
                    isEditDefault || isFormDefault ? 'has-default' : ''
                  }`}
                >
                  <div className="font-vault-card-top">
                    <div className="font-vault-card-meta">
                      <div className="font-vault-card-title-row">
                        <strong className="font-vault-card-name">{font.displayName}</strong>
                        <span className="font-format-pill">{font.format.toUpperCase()}</span>
                        <span
                          className={`font-source-pill ${
                            font.source === 'builtin' ? 'builtin' : 'imported'
                          }`}
                        >
                          {font.source === 'builtin'
                            ? t.fontVaultBuiltinTag
                            : t.fontVaultImportedTag}
                        </span>
                      </div>
                      <div className="font-vault-card-sub">
                        <span>{font.fileName}</span>
                        <span>·</span>
                        <span>{formatKb(font.byteLength)}</span>
                        {font.glyphCount > 0 && (
                          <>
                            <span>·</span>
                            <span>
                              {fmt(t.fontVaultExtraGlyphCount, {
                                count: font.glyphCount.toLocaleString(locale),
                              })}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="font-script-chips">
                        {font.scripts.map((sc) => (
                          <span key={sc} className="font-script-chip">
                            {SCRIPT_BADGE_LABELS[sc]}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="font-vault-card-actions">
                      <button
                        type="button"
                        className={`btn btn-xs ${
                          isEditDefault ? 'btn-primary' : 'btn-secondary'
                        }`}
                        onClick={() =>
                          onPrefsChanged({
                            ...prefs,
                            defaultDirectEditFontId: isEditDefault ? null : font.id,
                          })
                        }
                        title={t.fontVaultSetDefaultEdit}
                      >
                        {isEditDefault && <Check size={12} />}
                        <span>
                          {isEditDefault ? t.fontVaultDefaultEdit : t.fontVaultSetDefaultEdit}
                        </span>
                      </button>

                      <button
                        type="button"
                        className={`btn btn-xs ${
                          isFormDefault ? 'btn-primary' : 'btn-secondary'
                        }`}
                        onClick={() =>
                          onPrefsChanged({
                            ...prefs,
                            defaultFormFontId: isFormDefault ? null : font.id,
                          })
                        }
                        title={t.fontVaultSetDefaultForms}
                      >
                        {isFormDefault && <Check size={12} />}
                        <span>
                          {isFormDefault ? t.fontVaultDefaultForms : t.fontVaultSetDefaultForms}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => void handleExportFont(font)}
                        title={fmt(t.fontVaultExtraDownloadTitle, { fileName: font.fileName })}
                      >
                        <Download size={14} />
                      </button>

                      {font.source === 'imported' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon danger-text"
                          onClick={() => void handleDelete(font)}
                          title={t.fontVaultExtraDeleteTitle}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    className="font-vault-live-preview"
                    style={{
                      fontFamily: isLoaded
                        ? `"${font.cssFamily}", sans-serif`
                        : 'sans-serif',
                    }}
                  >
                    {previewText || font.displayName}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
