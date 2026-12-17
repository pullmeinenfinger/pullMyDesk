import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Contact,
  Download,
  FileCheck2,
  Globe,
  Move,
  QrCode,
  Type,
  Wifi,
  X,
} from 'lucide-react';
import type {
  QrErrorCorrectionLevel,
  QrPayloadPreset,
  QrStampCorner,
  QrStampOptions,
} from '../types/pdf';
import {
  encodeQrMatrix,
  renderQrCodePngDataUrl,
  renderQrCodeSvgString,
  stampVectorQrOntoPdf,
} from '../services/qrCodeEngine';
import { useUiPreferences } from '../i18n/I18nContext';

interface QrStudioModalProps {
  isOpen: boolean;
  fileName: string;
  sourceBytes: Uint8Array | null;
  pageCount: number;
  activePageIndex: number;
  selectedPages: number[];
  onClose: () => void;
  onApplyVectorQrPdf: (nextBytes: Uint8Array, summary: string) => Promise<void>;
  onPlaceDraggableQrOnPage: (pngDataUrl: string, label: string) => void;
  onToast: (msg: string) => void;
}

function downloadBytes(bytes: Uint8Array, name: string, mime: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const QrStudioModal: React.FC<QrStudioModalProps> = ({
  isOpen,
  fileName,
  sourceBytes,
  pageCount,
  activePageIndex,
  selectedPages,
  onClose,
  onApplyVectorQrPdf,
  onPlaceDraggableQrOnPage,
  onToast,
}) => {
  const { t, fmt } = useUiPreferences();
  const [preset, setPreset] = useState<QrPayloadPreset>('url');
  const [urlOrText, setUrlOrText] = useState<string>('https://example.com/verify/DOC-2026-001');

  // Structured Wi-Fi helper fields
  const [wifiSsid, setWifiSsid] = useState<string>('OfficeGuestWiFi');
  const [wifiPwd, setWifiPwd] = useState<string>('Welcome2026!');
  const [wifiEnc, setWifiEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');

  // Structured vCard helper fields
  const [vcName, setVcName] = useState<string>('Elena Vance');
  const [vcOrg, setVcOrg] = useState<string>('pullMyDesk');
  const [vcPhone, setVcPhone] = useState<string>('+49 30 1234567');
  const [vcEmail, setVcEmail] = useState<string>('elena@example.com');

  const [ecc, setEcc] = useState<QrErrorCorrectionLevel>('M');
  const [sizeMm, setSizeMm] = useState<number>(28);
  const [marginMm, setMarginMm] = useState<number>(12);
  const [corner, setCorner] = useState<QrStampCorner>('bottom-right');
  const [darkColorHex, setDarkColorHex] = useState<string>('#0f172a');
  const [whiteBackdrop, setWhiteBackdrop] = useState<boolean>(true);
  const [captionText, setCaptionText] = useState<string | null>(null);
  const activeCaption = captionText ?? t.qrDefaultCaption;
  const [pageScope, setPageScope] = useState<QrStampOptions['pageScope']>('current');

  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  const computedPayload = useMemo(() => {
    if (preset === 'wifi') {
      const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
      return `WIFI:T:${wifiEnc};S:${esc(wifiSsid)};P:${esc(wifiPwd)};;`;
    }
    if (preset === 'vcard') {
      return [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${vcName.trim()}`,
        vcOrg.trim() ? `ORG:${vcOrg.trim()}` : '',
        vcPhone.trim() ? `TEL:${vcPhone.trim()}` : '',
        vcEmail.trim() ? `EMAIL:${vcEmail.trim()}` : '',
        'END:VCARD',
      ]
        .filter(Boolean)
        .join('\n');
    }
    if (preset === 'doc-id') {
      return (
        urlOrText.trim() ||
        `DOC:${fileName}|DATE:${new Date().toISOString().slice(0, 10)}`
      );
    }
    const defaultQrUrl =
      (
        import.meta as { env?: Record<string, string | undefined> }
      ).env?.VITE_PUBLIC_APP_URL?.trim() || 'https://example.com';
    return urlOrText || defaultQrUrl;
  }, [preset, urlOrText, wifiSsid, wifiPwd, wifiEnc, vcName, vcOrg, vcPhone, vcEmail, fileName]);

  const qrPreview = useMemo(() => {
    try {
      const matrix = encodeQrMatrix(computedPayload, ecc);
      const svg = renderQrCodeSvgString(matrix, darkColorHex, whiteBackdrop, 3);
      return { matrix, svg, err: '' };
    } catch {
      return {
        matrix: null,
        svg: '',
        err: t.qrErrPayloadTooLong,
      };
    }
  }, [computedPayload, ecc, darkColorHex, whiteBackdrop, t.qrErrPayloadTooLong]);

  if (!isOpen) return null;

  const tabItems: Array<{ id: QrPayloadPreset; label: string; icon: typeof Globe }> = [
    { id: 'url', label: t.qrTabUrl, icon: Globe },
    { id: 'doc-id', label: t.qrTabDocId, icon: FileCheck2 },
    { id: 'wifi', label: t.qrTabWifi, icon: Wifi },
    { id: 'vcard', label: t.qrTabVcard, icon: Contact },
    { id: 'text', label: t.qrTabText, icon: Type },
  ];

  const handleStampVector = async () => {
    if (!sourceBytes || !qrPreview.matrix) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const opts: QrStampOptions = {
        payload: computedPayload,
        ecc,
        sizeMm,
        corner,
        marginMm,
        darkColorHex,
        whiteBackdrop,
        captionText: activeCaption,
        pageScope,
      };
      const { bytes, stampedPages, version } = await stampVectorQrOntoPdf(
        sourceBytes,
        opts,
        activePageIndex,
        selectedPages
      );
      const summary = fmt(
        stampedPages === 1 ? t.qrStampedSummaryOne : t.qrStampedSummaryMany,
        { version, count: stampedPages }
      );
      await onApplyVectorQrPdf(bytes, summary);
      setSuccessMsg(fmt(t.qrStampedSuccess, { summary }));
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      setErrorMsg(
        raw.startsWith('QR payload is too long') ? t.qrErrPayloadTooLong : t.qrErrStampFailed
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceMovable = () => {
    if (!qrPreview.matrix) return;
    const pngUrl = renderQrCodePngDataUrl(qrPreview.matrix, 640, darkColorHex, whiteBackdrop, 3);
    const activeTabLabel = tabItems.find((item) => item.id === preset)?.label ?? preset.toUpperCase();
    onPlaceDraggableQrOnPage(pngUrl, fmt(t.qrDraggableLabel, { type: activeTabLabel }));
    onClose();
  };

  const handleDownloadSvg = () => {
    if (!qrPreview.svg) return;
    const bytes = new TextEncoder().encode(qrPreview.svg);
    downloadBytes(bytes, 'pullmydesk-qrcode.svg', 'image/svg+xml');
    onToast(t.qrToastExportSvg);
  };

  const handleDownloadPng = () => {
    if (!qrPreview.matrix) return;
    const dataUrl = renderQrCodePngDataUrl(qrPreview.matrix, 1024, darkColorHex, whiteBackdrop, 3);
    const b64 = dataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    downloadBytes(bytes, 'pullmydesk-qrcode-1024px.png', 'image/png');
    onToast(t.qrToastExportPng);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="security-studio-modal" onClick={(e) => e.stopPropagation()}>
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge scanner-accent">
              <QrCode size={18} />
            </div>
            <div>
              <h3>{t.qrTitle}</h3>
              <span className="compress-sub">{t.qrSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            title={t.qrClose}
            aria-label={t.qrClose}
          >
            <X size={18} />
          </button>
        </div>

        {/* Payload Type Tabs */}
        <div className="sig-tabs">
          {tabItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`sig-tab ${preset === item.id ? 'active' : ''}`}
                onClick={() => {
                  setPreset(item.id);
                  if (item.id === 'doc-id' && urlOrText.startsWith('https://example.com')) {
                    setUrlOrText(
                      `DOC:${fileName.replace(/\.pdf$/i, '')}|VERIFIED:${new Date()
                        .toISOString()
                        .slice(0, 10)}`
                    );
                  }
                }}
              >
                <Icon size={14} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {(errorMsg || qrPreview.err) && (
          <div className="security-alert error">
            <span>{errorMsg || qrPreview.err}</span>
          </div>
        )}
        {successMsg && (
          <div className="security-alert success">
            <CheckCircle2 size={15} />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="security-two-col">
          {/* Left: Payload & Stamp Configuration */}
          <div className="security-card">
            {(preset === 'url' || preset === 'doc-id' || preset === 'text') && (
              <label className="ocr-field">
                <span>
                  {preset === 'url'
                    ? t.qrFieldTargetUrl
                    : preset === 'doc-id'
                      ? t.qrFieldDocRef
                      : t.qrFieldPlainText}
                </span>
                <textarea
                  rows={preset === 'text' ? 3 : 2}
                  value={urlOrText}
                  onChange={(e) => setUrlOrText(e.target.value)}
                  className="text-input"
                  style={{ resize: 'vertical', fontFamily: 'inherit' }}
                  placeholder={t.qrPayloadPlaceholder}
                />
              </label>
            )}

            {preset === 'wifi' && (
              <div className="cert-form-grid">
                <label className="ocr-field">
                  <span>{t.qrWifiSsidLabel}</span>
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    className="text-input"
                  />
                </label>
                <label className="ocr-field">
                  <span>{t.qrWifiSecurityLabel}</span>
                  <select
                    value={wifiEnc}
                    onChange={(e) => setWifiEnc(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                    className="select-input"
                  >
                    <option value="WPA">WPA / WPA2 / WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">{t.qrWifiSecurityOpen}</option>
                  </select>
                </label>
                {wifiEnc !== 'nopass' && (
                  <label className="ocr-field" style={{ gridColumn: '1 / -1' }}>
                    <span>{t.qrWifiPasswordLabel}</span>
                    <input
                      type="text"
                      value={wifiPwd}
                      onChange={(e) => setWifiPwd(e.target.value)}
                      className="text-input"
                    />
                  </label>
                )}
              </div>
            )}

            {preset === 'vcard' && (
              <div className="cert-form-grid">
                <label className="ocr-field">
                  <span>{t.qrVcardFullName}</span>
                  <input
                    type="text"
                    value={vcName}
                    onChange={(e) => setVcName(e.target.value)}
                    className="text-input"
                  />
                </label>
                <label className="ocr-field">
                  <span>{t.qrVcardOrg}</span>
                  <input
                    type="text"
                    value={vcOrg}
                    onChange={(e) => setVcOrg(e.target.value)}
                    className="text-input"
                  />
                </label>
                <label className="ocr-field">
                  <span>{t.qrVcardPhone}</span>
                  <input
                    type="text"
                    value={vcPhone}
                    onChange={(e) => setVcPhone(e.target.value)}
                    className="text-input"
                  />
                </label>
                <label className="ocr-field">
                  <span>{t.qrVcardEmail}</span>
                  <input
                    type="email"
                    value={vcEmail}
                    onChange={(e) => setVcEmail(e.target.value)}
                    className="text-input"
                  />
                </label>
              </div>
            )}

            <div className="cert-form-grid">
              <label className="ocr-field">
                <span>{t.qrStampPositionLabel}</span>
                <select
                  value={corner}
                  onChange={(e) => setCorner(e.target.value as QrStampCorner)}
                  className="select-input"
                >
                  <option value="bottom-right">{t.qrPosBottomRight}</option>
                  <option value="bottom-left">{t.qrPosBottomLeft}</option>
                  <option value="top-right">{t.qrPosTopRight}</option>
                  <option value="top-left">{t.qrPosTopLeft}</option>
                  <option value="center">{t.qrPosCenter}</option>
                </select>
              </label>

              <label className="ocr-field">
                <span>{t.qrTargetPagesLabel}</span>
                <select
                  value={pageScope}
                  onChange={(e) =>
                    setPageScope(e.target.value as QrStampOptions['pageScope'])
                  }
                  className="select-input"
                >
                  <option value="current">
                    {fmt(t.qrScopeCurrentPage, { page: activePageIndex + 1 })}
                  </option>
                  <option value="first">{t.qrScopeFirstPage}</option>
                  <option value="last">{t.qrScopeLastPage}</option>
                  {selectedPages.length > 0 && (
                    <option value="selected">
                      {fmt(t.qrScopeSelectedPages, { count: selectedPages.length })}
                    </option>
                  )}
                  <option value="all">{fmt(t.qrScopeAllPages, { count: pageCount })}</option>
                </select>
              </label>
            </div>

            <div className="cert-form-grid">
              <label className="ocr-field">
                <span>{fmt(t.qrPhysicalSizeLabel, { size: sizeMm })}</span>
                <input
                  type="range"
                  min={14}
                  max={65}
                  value={sizeMm}
                  onChange={(e) => setSizeMm(Number(e.target.value))}
                />
              </label>
              <label className="ocr-field">
                <span>{fmt(t.qrPageMarginLabel, { margin: marginMm })}</span>
                <input
                  type="range"
                  min={5}
                  max={35}
                  value={marginMm}
                  onChange={(e) => setMarginMm(Number(e.target.value))}
                />
              </label>
            </div>

            <div className="cert-form-grid">
              <label className="ocr-field">
                <span>{t.qrEccLabel}</span>
                <select
                  value={ecc}
                  onChange={(e) => setEcc(e.target.value as QrErrorCorrectionLevel)}
                  className="select-input"
                >
                  <option value="L">{t.qrEccLow}</option>
                  <option value="M">{t.qrEccMedium}</option>
                  <option value="Q">{t.qrEccQuartile}</option>
                  <option value="H">{t.qrEccHigh}</option>
                </select>
              </label>

              <label className="ocr-field">
                <span>{t.qrModuleColorLabel}</span>
                <input
                  type="color"
                  value={darkColorHex}
                  onChange={(e) => setDarkColorHex(e.target.value)}
                  className="color-swatch-input"
                />
              </label>
            </div>

            <label className="ocr-field">
              <span>{t.qrCaptionLabel}</span>
              <input
                type="text"
                value={activeCaption}
                onChange={(e) => setCaptionText(e.target.value)}
                placeholder={t.qrCaptionPlaceholder}
                className="text-input"
              />
            </label>

            <label className="perm-check-item">
              <input
                type="checkbox"
                checked={whiteBackdrop}
                onChange={(e) => setWhiteBackdrop(e.target.checked)}
              />
              <span>{t.qrWhiteBackdropLabel}</span>
            </label>
          </div>

          {/* Right: Live Vector QR Preview & Standalone Exports */}
          <div className="security-card qr-preview-card">
            <div className="security-card-head-between" style={{ width: '100%' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: 13.5 }}>{t.qrPreviewHeading}</h4>
                {qrPreview.matrix && (
                  <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {fmt(t.qrPreviewMeta, {
                      version: qrPreview.matrix.version,
                      size: qrPreview.matrix.size,
                      ecc,
                    })}
                  </span>
                )}
              </div>
              <div className="cert-head-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={!qrPreview.svg}
                  onClick={handleDownloadSvg}
                >
                  <Download size={12} />
                  <span>.SVG</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={!qrPreview.matrix}
                  onClick={handleDownloadPng}
                >
                  <Download size={12} />
                  <span>.PNG</span>
                </button>
              </div>
            </div>

            <div className="qr-stage-box">
              {qrPreview.svg ? (
                <div className="qr-card-frame">
                  <div
                    className="qr-svg-holder"
                    dangerouslySetInnerHTML={{ __html: qrPreview.svg }}
                  />
                  {activeCaption.trim() && (
                    <div className="qr-caption-preview" style={{ color: darkColorHex }}>
                      {activeCaption}
                    </div>
                  )}
                </div>
              ) : (
                <span className="unlock-sub">{t.qrPreviewEmpty}</span>
              )}
            </div>

            <div className="security-hint-note" style={{ width: '100%' }}>
              {t.qrPreviewTip}
            </div>
          </div>
        </div>

        <div className="security-footer-bar">
          <span className="security-footer-meta">
            {fmt(t.qrPayloadLength, { bytes: new TextEncoder().encode(computedPayload).length })}
          </span>
          <div className="security-footer-btns">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!qrPreview.matrix}
              onClick={handlePlaceMovable}
              title={t.qrPlaceDraggableTitle}
            >
              <Move size={15} />
              <span>{t.qrPlaceDraggableBtn}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!sourceBytes || !qrPreview.matrix || busy}
              onClick={handleStampVector}
            >
              <QrCode size={15} />
              <span>{busy ? t.qrStampingBtn : t.qrStampBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
