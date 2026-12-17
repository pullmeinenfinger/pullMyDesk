import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Scale, X } from 'lucide-react';
import { useUiPreferences } from '../i18n/I18nContext';

interface OpenSourceNoticesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OpenSourceNoticesModal: React.FC<OpenSourceNoticesModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useUiPreferences();
  const [noticeText, setNoticeText] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    fetch('./THIRD_PARTY_NOTICES.txt')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((txt) => {
        if (!cancelled) setNoticeText(txt);
      })
      .catch(() => {
        if (!cancelled) {
          setError(t.noticesLoadError);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    if (!noticeText) return;
    try {
      await navigator.clipboard.writeText(noticeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleDownload = () => {
    if (!noticeText) return;
    const blob = new Blob([noticeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'THIRD_PARTY_NOTICES.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card notices-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t.settingsLicenses}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="tpl-icon-badge notices-badge">
              <Scale size={17} />
            </div>
            <div>
              <h3>{t.settingsLicenses}</h3>
              <span className="compress-sub">{t.licensesModalSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t.noticesCloseAria}
            title={t.noticesCloseAria}
          >
            <X size={16} />
          </button>
        </div>

        <div className="notices-summary-strip">
          <span className="notices-pill">MIT</span>
          <span className="notices-pill">Apache-2.0</span>
          <span className="notices-pill">ISC</span>
          <span className="notices-pill">SIL OFL-1.1</span>
          <span className="notices-pill">BSD-2-Clause</span>
          <span className="notices-pill">Zlib / 0BSD</span>
          <span className="notices-pill">MPL-2.0 (Tauri)</span>
        </div>

        <div className="notices-scroll-body">
          {loading ? (
            <div className="notices-status">{t.noticesLoading}</div>
          ) : error ? (
            <div className="form-error">{error}</div>
          ) : (
            <pre className="notices-pre">{noticeText}</pre>
          )}
        </div>

        <div className="tpl-studio-footer">
          <span className="tpl-footer-filename">{t.noticesFooterBundled}</span>
          <div className="tpl-footer-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!noticeText}
              onClick={handleCopy}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? t.noticesCopied : t.noticesCopy}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!noticeText}
              onClick={handleDownload}
            >
              <Download size={13} />
              <span>{t.noticesDownloadTxt}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
