import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  BookMarked,
  BrainCircuit,
  Camera,
  ClipboardEdit,
  Columns2,
  Database,
  EyeOff,
  FileArchive,
  FileText,
  FileType,
  Files,
  FolderPlus,
  GitCompare,
  LayoutGrid,
  LayoutTemplate,
  Minimize2,
  Palette,
  PenTool,
  Printer,
  QrCode,
  Ruler,
  ScanText,
  Scissors,
  Search,
  ShieldCheck,
  Spline,
  SquarePen,
  Stamp,
  Wand2,
  X,
} from 'lucide-react';
import { useUiPreferences } from '../i18n/I18nContext';

export type FeatureHubActionId =
  | 'overview'
  | 'viewer'
  | 'direct-edit'
  | 'forms'
  | 'redact'
  | 'search'
  | 'split-view'
  | 'font-vault'
  | 'scan'
  | 'ocr'
  | 'upscale'
  | 'archival'
  | 'convert'
  | 'templates'
  | 'merge'
  | 'canvas'
  | 'measure'
  | 'sign-vault'
  | 'security'
  | 'qr'
  | 'stamps'
  | 'diff'
  | 'print'
  | 'prepress-export'
  | 'layout'
  | 'compress'
  | 'doc-ai'
  | 'study'
  | 'ledger'
  | 'batch';

type HubCategoryId =
  | 'all'
  | 'read-edit'
  | 'scan-enhance'
  | 'convert-create'
  | 'security-sign'
  | 'layout-print'
  | 'ai-ledger';

type PastelTone = 'sky' | 'amber' | 'lavender' | 'mint' | 'peach' | 'rose';

interface HubFeatureDef {
  id: FeatureHubActionId;
  category: Exclude<HubCategoryId, 'all'>;
  tone: PastelTone;
  icon: React.ComponentType<{ size?: number }>;
  title: string;
  desc: string;
  keywords: string;
  requiresPdf?: boolean;
  badge?: string;
}

interface FeatureHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRunAction: (action: FeatureHubActionId) => void;
  hasPdf: boolean;
  isBusy: boolean;
  pageCount: number;
  scannedPagesCount: number;
  formFieldCount: number;
  savedSignaturesCount: number;
  vaultFontsCount?: number;
}

export const FeatureHubModal: React.FC<FeatureHubModalProps> = ({
  isOpen,
  onClose,
  onRunAction,
  hasPdf,
  isBusy,
  pageCount,
  scannedPagesCount,
  formFieldCount,
  savedSignaturesCount,
  vaultFontsCount = 0,
}) => {
  const { t, fmt } = useUiPreferences();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<HubCategoryId>('all');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveCategory('all');
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const categories = useMemo<
    { id: HubCategoryId; label: string; tone?: PastelTone }[]
  >(
    () => [
      { id: 'all', label: t.hubCatAll },
      { id: 'read-edit', label: t.hubCatReadEdit, tone: 'sky' },
      { id: 'scan-enhance', label: t.hubCatScanEnhance, tone: 'amber' },
      { id: 'convert-create', label: t.hubCatConvertCreate, tone: 'lavender' },
      { id: 'security-sign', label: t.hubCatSecuritySign, tone: 'mint' },
      { id: 'layout-print', label: t.hubCatLayoutPrint, tone: 'peach' },
      { id: 'ai-ledger', label: t.hubCatAiLedger, tone: 'rose' },
    ],
    [t]
  );

  const features = useMemo<HubFeatureDef[]>(
    () => [
      // 1. Read & Edit
      {
        id: 'overview',
        category: 'read-edit',
        tone: 'sky',
        icon: LayoutGrid,
        title: t.featOverviewTitle,
        desc: t.featOverviewDesc,
        keywords: 'grid pages reorder rotate duplicate delete sayfalar uebersicht',
        badge: pageCount > 0 ? String(pageCount) : undefined,
      },
      {
        id: 'viewer',
        category: 'read-edit',
        tone: 'sky',
        icon: FileText,
        title: t.featViewerTitle,
        desc: t.featViewerDesc,
        keywords: 'read continuous scroll spread book thumbnail goruntuleyici ansicht',
      },
      {
        id: 'direct-edit',
        category: 'read-edit',
        tone: 'sky',
        icon: SquarePen,
        title: t.featDirectEditTitle,
        desc: t.featDirectEditDesc,
        keywords: 'edit text paragraph align undo multi select duzenle bearbeiten',
        requiresPdf: true,
      },
      {
        id: 'forms',
        category: 'read-edit',
        tone: 'sky',
        icon: ClipboardEdit,
        title: t.featFormsTitle,
        desc: t.featFormsDesc,
        keywords: 'form acroform fill sign stamp autofill json csv batch formular',
        requiresPdf: true,
        badge: formFieldCount > 0 ? String(formFieldCount) : undefined,
      },
      {
        id: 'redact',
        category: 'read-edit',
        tone: 'sky',
        icon: EyeOff,
        title: t.featRedactTitle,
        desc: t.featRedactDesc,
        keywords: 'redact scrub censor privacy black karart redaksiyon schwaerzen',
        requiresPdf: true,
      },
      {
        id: 'search',
        category: 'read-edit',
        tone: 'sky',
        icon: Search,
        title: t.featSearchTitle,
        desc: t.featSearchDesc,
        keywords: 'find search ctrl+f ara bul suchen',
        requiresPdf: true,
      },
      {
        id: 'split-view',
        category: 'read-edit',
        tone: 'sky',
        icon: Columns2,
        title: t.featSplitViewTitle,
        desc: t.featSplitViewDesc,
        keywords: 'split view side by side multi tab tabs sync scroll copy page bolunmus sekme geteilt',
        requiresPdf: true,
      },
      {
        id: 'font-vault',
        category: 'read-edit',
        tone: 'sky',
        icon: FileType,
        title: t.featFontVaultTitle,
        desc: t.featFontVaultDesc,
        keywords: 'font fonts ttf otf unicode turkish german cyrillic greek typeface yazi tipi schriftart',
        badge: vaultFontsCount > 0 ? String(vaultFontsCount) : undefined,
      },

      // 2. Scan & OCR
      {
        id: 'scan',
        category: 'scan-enhance',
        tone: 'amber',
        icon: Camera,
        title: t.featScanTitle,
        desc: t.featScanDesc,
        keywords: 'camera scan photo xerox id card passport book split tara scannen',
      },
      {
        id: 'ocr',
        category: 'scan-enhance',
        tone: 'amber',
        icon: ScanText,
        title: t.featOcrTitle,
        desc: t.featOcrDesc,
        keywords: 'ocr tesseract wasm recognize text scan metin tanima texterkennung',
        requiresPdf: true,
        badge: scannedPagesCount > 0 ? `${scannedPagesCount}` : undefined,
      },
      {
        id: 'upscale',
        category: 'scan-enhance',
        tone: 'amber',
        icon: Wand2,
        title: t.featUpscaleTitle,
        desc: t.featUpscaleDesc,
        keywords: 'upscale hd super resolution sharpen lanczos 2x 4x netlestir schaerfen',
      },
      {
        id: 'archival',
        category: 'scan-enhance',
        tone: 'amber',
        icon: FileArchive,
        title: t.featArchivalTitle,
        desc: t.featArchivalDesc,
        keywords: 'deskew straighten zugferd factur-x xml attachment font metadata ekler anhaenge',
        requiresPdf: true,
      },

      // 3. Convert & Canvas
      {
        id: 'templates',
        category: 'convert-create',
        tone: 'lavender',
        icon: LayoutTemplate,
        title: t.featTemplatesTitle,
        desc: t.featTemplatesDesc,
        keywords:
          'template templates academic ieee apa research opinion op-ed essay news newspaper broadsheet magazine flyer poster report newsletter reflow restyle sablon makale gazete dergi vorlage artikel zeitung',
        badge: '8',
      },
      {
        id: 'convert',
        category: 'convert-create',
        tone: 'lavender',
        icon: ArrowRightLeft,
        title: t.featConvertTitle,
        desc: t.featConvertDesc,
        keywords: 'convert word docx pptx excel xlsx csv png jpg markdown html donustur konvertieren',
        requiresPdf: true,
      },
      {
        id: 'merge',
        category: 'convert-create',
        tone: 'lavender',
        icon: FolderPlus,
        title: t.featMergeTitle,
        desc: t.featMergeDesc,
        keywords: 'merge append combine insert file birlestir zusammenfuehren',
      },
      {
        id: 'canvas',
        category: 'convert-create',
        tone: 'lavender',
        icon: Spline,
        title: t.featCanvasTitle,
        desc: t.featCanvasDesc,
        badge: t.hubExtraCanvasBadge,
        keywords:
          'canvas sketch draw infinite artboard magazine flyer brochure poster spread layout bleed guides column linked text wrap drop cap mask crop vector pdf tuval dergi brosur leinwand magazin broschure',
      },
      {
        id: 'measure',
        category: 'convert-create',
        tone: 'lavender',
        icon: Ruler,
        title: t.featMeasureTitle,
        desc: t.featMeasureDesc,
        keywords: 'measure ruler blueprint area angle takeoff scale olcum metraj messen bauplan',
        requiresPdf: true,
      },

      // 4. Sign & Security
      {
        id: 'sign-vault',
        category: 'security-sign',
        tone: 'mint',
        icon: PenTool,
        title: t.featSignVaultTitle,
        desc: t.featSignVaultDesc,
        keywords: 'sign signature draw ink vault imza muhur signatur unterschrift',
        badge: savedSignaturesCount > 0 ? String(savedSignaturesCount) : undefined,
      },
      {
        id: 'security',
        category: 'security-sign',
        tone: 'mint',
        icon: ShieldCheck,
        title: t.featSecurityTitle,
        desc: t.featSecurityDesc,
        keywords: 'password encrypt unlock x509 certificate pkcs7 rsa asn1 verify sifre guvenlik sicherheit',
        requiresPdf: true,
      },
      {
        id: 'qr',
        category: 'security-sign',
        tone: 'mint',
        icon: QrCode,
        title: t.featQrTitle,
        desc: t.featQrDesc,
        keywords: 'qr code barcode url wifi vcard vector stamp karekod',
        requiresPdf: true,
      },
      {
        id: 'stamps',
        category: 'security-sign',
        tone: 'mint',
        icon: Stamp,
        title: t.featStampsTitle,
        desc: t.featStampsDesc,
        keywords: 'stamp approved paid confidential kase damga stempel',
        requiresPdf: true,
      },
      {
        id: 'diff',
        category: 'security-sign',
        tone: 'mint',
        icon: GitCompare,
        title: t.featDiffTitle,
        desc: t.featDiffDesc,
        keywords: 'compare diff redline heatmap karsilastir fark vergleichen',
        requiresPdf: true,
      },

      // 5. Layout & Print
      {
        id: 'prepress-export',
        category: 'layout-print',
        tone: 'peach',
        icon: Palette,
        title: t.featPrepressExportTitle,
        desc: t.featPrepressExportDesc,
        keywords:
          'export save cmyk rgb srgb grayscale dpi bleed crop marks registration color bars pdf/x fogra swop prepress offset press baski matbaa druck beschnitt',
        requiresPdf: true,
        badge: 'CMYK',
      },
      {
        id: 'print',
        category: 'layout-print',
        tone: 'peach',
        icon: Printer,
        title: t.featPrintTitle,
        desc: t.featPrintDesc,
        keywords: 'print dialog booklet n-up handout poster tile ctrl+p yazdir kitapcik drucken broschuere',
        requiresPdf: true,
      },
      {
        id: 'layout',
        category: 'layout-print',
        tone: 'peach',
        icon: Scissors,
        title: t.featLayoutTitle,
        desc: t.featLayoutDesc,
        keywords: 'split burst extract bates watermark crop trim margin bolme filigran kirpma teilen wasserzeichen',
        requiresPdf: true,
      },
      {
        id: 'compress',
        category: 'layout-print',
        tone: 'peach',
        icon: Minimize2,
        title: t.featCompressTitle,
        desc: t.featCompressDesc,
        keywords: 'compress shrink optimize dpi size sikistir kucult komprimieren',
        requiresPdf: true,
      },

      // 6. AI, Study & Ledger
      {
        id: 'doc-ai',
        category: 'ai-ledger',
        tone: 'rose',
        icon: BrainCircuit,
        title: t.featDocAiTitle,
        desc: t.featDocAiDesc,
        keywords: 'ai summary brief qa invoice receipt parse ozet fatura soru cevap rechnung zusammenfassung',
        requiresPdf: true,
      },
      {
        id: 'study',
        category: 'ai-ledger',
        tone: 'rose',
        icon: BookMarked,
        title: t.featStudyTitle,
        desc: t.featStudyDesc,
        keywords: 'study anki flashcards tts audiobook read aloud markdown sesli okuma vorlesen lernkarten',
        requiresPdf: true,
      },
      {
        id: 'ledger',
        category: 'ai-ledger',
        tone: 'rose',
        icon: Database,
        title: t.featLedgerTitle,
        desc: t.featLedgerDesc,
        keywords: 'ledger bookkeeping csv payroll hr invoice bank reconcile cari ekstre muhasebe bordro buchhaltung lohn',
      },
      {
        id: 'batch',
        category: 'ai-ledger',
        tone: 'rose',
        icon: Files,
        title: t.featBatchTitle,
        desc: t.featBatchDesc,
        keywords: 'batch bulk zip multiple pdfs toplu stapelverarbeitung',
      },
    ],
    [t, pageCount, scannedPagesCount, formFieldCount, savedSignaturesCount, vaultFontsCount]
  );

  const filteredFeatures = useMemo(() => {
    const q = query.trim().toLowerCase();
    return features.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (!q) return true;
      const hay = `${item.title} ${item.desc} ${item.keywords}`.toLowerCase();
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    });
  }, [features, query, activeCategory]);

  const groupedSections = useMemo(() => {
    const cats = categories.filter((c) => c.id !== 'all');
    return cats
      .map((cat) => ({
        category: cat,
        items: filteredFeatures.filter((f) => f.category === cat.id),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [categories, filteredFeatures]);

  if (!isOpen) return null;

  return (
    <div className="feature-hub-backdrop" onClick={onClose}>
      <div
        className="feature-hub-card"
        role="dialog"
        aria-modal="true"
        aria-label={t.hubTitle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="feature-hub-header">
          <div className="feature-hub-title-wrap">
            <div className="feature-hub-logo">
              <LayoutGrid size={17} />
            </div>
            <div>
              <h2>{t.hubTitle}</h2>
              <p>{t.hubSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            title={t.hubExtraCloseEsc}
          >
            <X size={18} />
          </button>
        </div>

        <div className="feature-hub-controls">
          <div className="feature-hub-search-row">
            <Search size={16} className="feature-hub-search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              className="feature-hub-search-input"
              value={query}
              placeholder={t.hubSearchPlaceholder}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredFeatures.length > 0) {
                  const first = filteredFeatures.find((f) => !(f.requiresPdf && !hasPdf));
                  if (first) {
                    onClose();
                    onRunAction(first.id);
                  }
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="feature-hub-search-clear"
                onClick={() => setQuery('')}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="feature-hub-cat-pills" role="tablist">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.id}
                className={`hub-cat-pill ${activeCategory === cat.id ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="feature-hub-body">
          {groupedSections.length === 0 ? (
            <div className="feature-hub-empty">{t.hubNoMatches}</div>
          ) : (
            groupedSections.map(({ category, items }) => (
              <section key={category.id} className="feature-hub-group">
                <div className="feature-hub-group-head">
                  <span className={`hub-group-dot ${category.tone || 'sky'}`} />
                  <span>{category.label}</span>
                </div>
                <div className="feature-hub-grid">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const disabled = isBusy || Boolean(item.requiresPdf && !hasPdf);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="feature-hub-item"
                        disabled={disabled}
                        onClick={() => {
                          onClose();
                          onRunAction(item.id);
                        }}
                      >
                        <div className={`hub-item-ico ${item.tone}`}>
                          <Icon size={17} />
                        </div>
                        <div className="hub-item-text">
                          <div className="hub-item-top">
                            <strong>{item.title}</strong>
                            {item.badge && <span className="hub-item-badge">{item.badge}</span>}
                          </div>
                          <span>{item.desc}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        <div className="feature-hub-footer">
          <span>{t.hubQuickTip}</span>
          <span>{fmt(t.hubExtraFooterTools, { count: features.length })}</span>
        </div>
      </div>
    </div>
  );
};
