import React, { useEffect, useRef, useState } from 'react';
import { Eraser, ImageUp, PenTool, Save, Type, X } from 'lucide-react';
import type { SavedSignature, SignatureKind } from '../types/pdf';
import {
  extractSignatureFromImage,
  renderTypedSignature,
  trimCanvasToInk,
} from '../services/signatureVault';
import { useUiPreferences } from '../i18n/I18nContext';

interface SignatureCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveSignature: (sig: SavedSignature) => void;
}

const INK_COLORS = [
  { labelKey: 'sigModalInkMidnight', value: '#0f172a' },
  { labelKey: 'sigModalInkRoyalBlue', value: '#1d4ed8' },
  { labelKey: 'sigModalInkCrimson', value: '#b91c1c' },
] as const;

export const SignatureCreatorModal: React.FC<SignatureCreatorModalProps> = ({
  isOpen,
  onClose,
  onSaveSignature,
}) => {
  const { t } = useUiPreferences();
  const [tab, setTab] = useState<SignatureKind>('draw');
  const [name, setName] = useState<string>(() => t.sigModalDefaultName);
  const prevDefaultNameRef = useRef<string>(t.sigModalDefaultName);
  const [inkColor, setInkColor] = useState<string>('#0f172a');

  // Draw state
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [hasStrokes, setHasStrokes] = useState<boolean>(false);

  // Type state
  const [typedText, setTypedText] = useState<string>('');
  const [fontStyle, setFontStyle] = useState<'cursive' | 'serif-italic' | 'mono-sign'>('cursive');

  // Upload state
  const [uploadPreview, setUploadPreview] = useState<{
    dataUrl: string;
    aspectRatio: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    setName((curr) => {
      if (!curr.trim() || curr === prevDefaultNameRef.current) {
        return t.sigModalDefaultName;
      }
      return curr;
    });
    prevDefaultNameRef.current = t.sigModalDefaultName;
  }, [t.sigModalDefaultName, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (tab === 'draw' && drawCanvasRef.current) {
      const c = drawCanvasRef.current;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, c.width, c.height);
      }
      setHasStrokes(false);
    }
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const getCanvasCoordinates = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getCanvasCoordinates(e);
    lastPtRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
      setHasStrokes(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !drawCanvasRef.current || !lastPtRef.current) return;
    const canvas = drawCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getCanvasCoordinates(e);
    const prev = lastPtRef.current;
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    // Subtle velocity-sensitive stroke width for natural pen feel
    const lineWidth = Math.max(2.1, Math.min(5.2, 4.8 - dist * 0.06));

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPtRef.current = pt;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleClearCanvas = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const extracted = await extractSignatureFromImage(file, inkColor);
      if (!extracted) {
        setErrorMsg(t.sigModalErrNoInk);
        return;
      }
      setUploadPreview(extracted);
    } catch {
      setErrorMsg(t.sigModalErrReadImage);
    }
  };

  const handleSave = () => {
    setErrorMsg('');
    let output: { dataUrl: string; aspectRatio: number } | null = null;

    if (tab === 'draw') {
      if (!drawCanvasRef.current || !hasStrokes) {
        setErrorMsg(t.sigModalErrDrawFirst);
        return;
      }
      output = trimCanvasToInk(drawCanvasRef.current, 14);
    } else if (tab === 'type') {
      output = renderTypedSignature(typedText, inkColor, fontStyle);
      if (!output) {
        setErrorMsg(t.sigModalErrEnterName);
        return;
      }
    } else if (tab === 'upload') {
      output = uploadPreview;
      if (!output) {
        setErrorMsg(t.sigModalErrChooseImage);
        return;
      }
    }

    if (!output) {
      setErrorMsg(t.sigModalErrGenerate);
      return;
    }

    onSaveSignature({
      id: crypto.randomUUID(),
      name: name.trim() || t.sigModalSavedDefaultName,
      dataUrl: output.dataUrl,
      aspectRatio: output.aspectRatio,
      kind: tab,
      inkColor,
      createdAt: Date.now(),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{t.sigModalTitle}</h3>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            title={t.sigModalCloseTitle}
            aria-label={t.sigModalCloseTitle}
          >
            <X size={18} />
          </button>
        </div>

        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${tab === 'draw' ? 'active' : ''}`}
            onClick={() => setTab('draw')}
          >
            <PenTool size={15} /> {t.sigModalTabDraw}
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'type' ? 'active' : ''}`}
            onClick={() => setTab('type')}
          >
            <Type size={15} /> {t.sigModalTabType}
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'upload' ? 'active' : ''}`}
            onClick={() => setTab('upload')}
          >
            <ImageUp size={15} /> {t.sigModalTabUpload}
          </button>
        </div>

        <div className="sig-controls-row">
          <label className="field-group">
            <span>{t.sigModalLabelField}</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.sigModalLabelPlaceholder}
              className="text-input"
            />
          </label>

          <div className="field-group">
            <span>{t.sigModalInkColor}</span>
            <div className="ink-swatches">
              {INK_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className={`ink-swatch ${inkColor === c.value ? 'selected' : ''}`}
                  style={{ backgroundColor: c.value }}
                  onClick={() => setInkColor(c.value)}
                  title={t[c.labelKey]}
                />
              ))}
            </div>
          </div>
        </div>

        {tab === 'draw' && (
          <div className="sig-pad-area">
            <canvas
              ref={drawCanvasRef}
              width={760}
              height={240}
              className="sig-draw-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />
            <div className="sig-pad-baseline" />
            <button
              type="button"
              className="btn btn-ghost btn-sm sig-clear-btn"
              onClick={handleClearCanvas}
            >
              <Eraser size={14} /> {t.sigModalClearPad}
            </button>
          </div>
        )}

        {tab === 'type' && (
          <div className="sig-type-area">
            <input
              type="text"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder={t.sigModalTypePlaceholder}
              className="text-input large"
              autoFocus
            />
            <div className="font-style-pills">
              {(
                [
                  ['cursive', t.sigModalFontCursive],
                  ['serif-italic', t.sigModalFontSerif],
                  ['mono-sign', t.sigModalFontMono],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`pill-btn ${fontStyle === id ? 'active' : ''}`}
                  onClick={() => setFontStyle(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="sig-type-preview" style={{ color: inkColor }}>
              <span className={`preview-font-${fontStyle}`}>
                {typedText.trim() || t.sigModalTypePreview}
              </span>
            </div>
          </div>
        )}

        {tab === 'upload' && (
          <div className="sig-upload-area">
            <label className="upload-dropzone">
              <ImageUp size={24} />
              <span>{t.sigModalUploadHint}</span>
              <input type="file" accept="image/*" onChange={handleUploadFile} hidden />
            </label>
            {uploadPreview && (
              <div className="upload-preview-box">
                <img src={uploadPreview.dataUrl} alt={t.sigModalUploadPreviewAlt} />
              </div>
            )}
          </div>
        )}

        {errorMsg && <div className="form-error">{errorMsg}</div>}

        <div className="modal-footer">
          <span className="vault-privacy-note">{t.sigModalPrivacyNote}</span>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t.sigModalCancel}
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSave}>
              <Save size={15} /> {t.sigModalSaveBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
