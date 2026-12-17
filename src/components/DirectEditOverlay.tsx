import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  Copy,
  FileType,
  Highlighter,
  ImagePlus,
  ImageUp,
  Italic,
  Redo2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import type {
  EditFontFamily,
  EditableImageObject,
  EditablePageElement,
  EditableShapeObject,
  EditableTextObject,
  FontVaultPreferences,
  VaultFontEntry,
} from '../types/pdf';
import {
  ensureVaultFontBytes,
  resolveLiveCssFontFamily,
} from '../services/fontVaultEngine';
import {
  alignDirectEditElements,
  cloneEditableElements,
  computeDirectEditBounds,
  computeDirectEditSnap,
  deleteDirectEditElements,
  distributeDirectEditElements,
  duplicateDirectEditElements,
  findDirectEditElementsInMarquee,
  matchDirectEditElementsSize,
  translateDirectEditElements,
  type DirectEditAlignMode,
  type DirectEditDistributeAxis,
  type PercentRect,
} from '../services/directEditOps';
import { useUiPreferences } from '../i18n/I18nContext';

export interface DirectEditSharedProps {
  pageIndex: number;
  pageWidthPt: number;
  pageHeightPt: number;
  elements: EditablePageElement[];
  selectedIds: string[];
  editingTextId: string | null;
  onSelectIds: (ids: string[]) => void;
  onEditTextId: (id: string | null) => void;
  onChangeElements: (next: EditablePageElement[]) => void;
  onCommitElementsChange: (next: EditablePageElement[]) => void;
  onPushEditSnapshot: (snapshot: EditablePageElement[]) => void;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  vaultFonts?: VaultFontEntry[];
  fontPrefs?: FontVaultPreferences;
  onOpenFontVault?: () => void;
}

interface DirectEditRibbonProps extends DirectEditSharedProps {
  isLoadingElements: boolean;
  isInspectorOpen?: boolean;
  onToggleInspector?: () => void;
  onCommitEdits: () => void;
  onDiscardEdits: () => void;
}

interface DirectEditInspectorProps extends DirectEditSharedProps {
  onClose: () => void;
}

interface DirectEditSurfaceProps extends DirectEditSharedProps {
  zoom: number;
}

function readImageFileAsDataUrl(
  file: File,
  invalidImageError: string
): Promise<{ dataUrl: string; aspect: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(invalidImageError));
      img.onload = () => {
        resolve({
          dataUrl: String(reader.result),
          aspect: img.width / Math.max(1, img.height),
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const DirectEditRibbon: React.FC<DirectEditRibbonProps> = ({
  pageIndex,
  pageWidthPt,
  pageHeightPt,
  elements,
  selectedIds,
  onSelectIds,
  onEditTextId,
  onCommitElementsChange,
  canUndo,
  canRedo,
  undoCount,
  onUndo,
  onRedo,
  vaultFonts = [],
  fontPrefs,
  onOpenFontVault,
  isLoadingElements,
  isInspectorOpen = false,
  onToggleInspector,
  onCommitEdits,
  onDiscardEdits,
}) => {
  const { t, fmt } = useUiPreferences();
  const addImageInputRef = useRef<HTMLInputElement | null>(null);

  const selectedIdSet = new Set(selectedIds);
  const selectedElements = elements.filter((el) => selectedIdSet.has(el.id) && !el.isDeleted);

  const pendingCount = elements.filter(
    (el) =>
      (!el.isOriginalPdfObject && !el.isDeleted) ||
      (el.isOriginalPdfObject && (el.isModified || el.isDeleted))
  ).length;

  const getNextTopZ = () => elements.reduce((max, el) => Math.max(max, el.zIndex), 10) + 1;

  const handleAddTextBlock = () => {
    const id = crypto.randomUUID();
    const newText: EditableTextObject = {
      id,
      pageIndex,
      kind: 'text',
      isOriginalPdfObject: false,
      isModified: true,
      isDeleted: false,
      zIndex: getNextTopZ(),
      origXPercent: 0,
      origYPercent: 0,
      origWidthPercent: 0,
      origHeightPercent: 0,
      origBgRgb: [1, 1, 1],
      xPercent: 16,
      yPercent: 22,
      widthPercent: 48,
      heightPercent: 6,
      rotationDeg: 0,
      opacity: 1,
      text: t.directEditDefaultTextBlock,
      originalText: '',
      fontFamily: 'sans',
      customFontId: fontPrefs?.defaultDirectEditFontId || undefined,
      bold: false,
      italic: false,
      fontSizePt: 14,
      lineHeightRatio: 1.28,
      align: 'left',
      colorHex: '#0f172a',
    };
    onCommitElementsChange([...elements, newText]);
    onSelectIds([id]);
    onEditTextId(id);
  };

  const handleAddShape = (variant: 'rectangle' | 'highlight') => {
    const id = crypto.randomUUID();
    const isHighlight = variant === 'highlight';
    const newShape: EditableShapeObject = {
      id,
      pageIndex,
      kind: 'shape',
      shapeVariant: variant,
      isOriginalPdfObject: false,
      isModified: true,
      isDeleted: false,
      zIndex: getNextTopZ(),
      origXPercent: 0,
      origYPercent: 0,
      origWidthPercent: 0,
      origHeightPercent: 0,
      origBgRgb: [1, 1, 1],
      xPercent: 20,
      yPercent: 28,
      widthPercent: isHighlight ? 38 : 32,
      heightPercent: isHighlight ? 4.5 : 14,
      rotationDeg: 0,
      opacity: isHighlight ? 0.38 : 1,
      fillHex: isHighlight ? '#facc15' : 'transparent',
      strokeHex: isHighlight ? 'transparent' : '#2563eb',
      strokeWidthPt: isHighlight ? 0 : 2,
    };
    onCommitElementsChange([...elements, newShape]);
    onSelectIds([id]);
    onEditTextId(null);
  };

  const handleInsertImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const { dataUrl, aspect } = await readImageFileAsDataUrl(file, t.directEditErrInvalidImage);
    const pageAspect = pageWidthPt / Math.max(1, pageHeightPt);
    const wPct = 34;
    const hPct = Math.min(60, Math.max(6, (wPct * pageAspect) / Math.max(0.2, aspect)));
    const id = crypto.randomUUID();

    const newImg: EditableImageObject = {
      id,
      pageIndex,
      kind: 'image',
      isOriginalPdfObject: false,
      isModified: true,
      isDeleted: false,
      zIndex: getNextTopZ(),
      origXPercent: 0,
      origYPercent: 0,
      origWidthPercent: 0,
      origHeightPercent: 0,
      origBgRgb: [1, 1, 1],
      xPercent: 22,
      yPercent: 26,
      widthPercent: wPct,
      heightPercent: hPct,
      rotationDeg: 0,
      opacity: 1,
      dataUrl,
      intrinsicAspect: aspect,
      label: file.name,
    };
    onCommitElementsChange([...elements, newImg]);
    onSelectIds([id]);
    onEditTextId(null);
  };

  return (
    <div className="direct-edit-ribbon calm-slim-ribbon">
      <input
        ref={addImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={handleInsertImageFile}
      />

      <div className="edit-ribbon-tools">
        <div className="edit-undo-cluster" role="group" aria-label={t.directEditUndoRedoGroup}>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            disabled={!canUndo}
            onClick={onUndo}
            title={
              undoCount > 0 ? fmt(t.directEditUndoWithSteps, { count: undoCount }) : t.directEditUndo
            }
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            disabled={!canRedo}
            onClick={onRedo}
            title={t.directEditRedo}
          >
            <Redo2 size={14} />
          </button>
        </div>

        <div className="toolbar-divider" />

        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={handleAddTextBlock}
          title={t.editAddText}
        >
          <Type size={13} />
          <span>{t.editAddText}</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={() => addImageInputRef.current?.click()}
          title={t.editAddImage}
        >
          <ImagePlus size={13} />
          <span>{t.editAddImage}</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={() => handleAddShape('rectangle')}
          title={t.editAddBox}
        >
          <Square size={13} />
          <span>{t.editAddBox}</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={() => handleAddShape('highlight')}
          title={t.editAddHighlight}
        >
          <Highlighter size={13} />
          <span className="hide-lg">{t.editAddHighlight}</span>
        </button>

        {onOpenFontVault && (
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onOpenFontVault}
            title={t.featFontVaultTitle}
          >
            <FileType size={13} />
            <span>{t.fontVaultBtn}</span>
            {vaultFonts.length > 0 && <span className="mini-badge">{vaultFonts.length}</span>}
          </button>
        )}

        {selectedElements.length > 0 ? (
          <span className="direct-edit-sel-badge hide-sm">
            {selectedElements.length} {t.editSelectedCount}
          </span>
        ) : (
          !isLoadingElements && (
            <span className="edit-status-hint hide-md">{t.editHintEmpty}</span>
          )
        )}
      </div>

      <div className="edit-ribbon-commit">
        {isLoadingElements && (
          <span className="edit-status-hint">{t.directEditInspecting}</span>
        )}
        {pendingCount > 0 && (
          <>
            <span className="pending-edits-pill">
              {fmt(pendingCount === 1 ? t.directEditPendingOne : t.directEditPendingMany, {
                count: pendingCount,
              })}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={onDiscardEdits}
              title={t.editReset}
            >
              <RotateCcw size={13} />
              <span>{t.editReset}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={onCommitEdits}
              title={t.editApply}
            >
              <Check size={13} />
              <span>{t.editApply}</span>
            </button>
          </>
        )}
        {onToggleInspector && (
          <button
            type="button"
            className={`btn btn-ghost btn-xs ${isInspectorOpen ? 'active-toggle' : ''}`}
            onClick={onToggleInspector}
            title={t.viewerInspector}
          >
            <SlidersHorizontal size={13} />
            <span className="hide-sm">{t.viewerInspector}</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const DirectEditInspector: React.FC<DirectEditInspectorProps> = ({
  elements,
  selectedIds,
  onSelectIds,
  onEditTextId,
  onCommitElementsChange,
  vaultFonts = [],
  onOpenFontVault,
  onClose,
}) => {
  const { t } = useUiPreferences();
  const replaceImageInputRef = useRef<HTMLInputElement | null>(null);

  const selectedIdSet = new Set(selectedIds);
  const selectedElements = elements.filter((el) => selectedIdSet.has(el.id) && !el.isDeleted);
  const selectedElement = selectedElements[0] || null;
  const hasSelectedText = selectedElements.some((el) => el.kind === 'text');
  const firstSelectedText =
    (selectedElements.find((el) => el.kind === 'text') as EditableTextObject | undefined) || null;
  const hasSelectedEditableShape = selectedElements.some(
    (el) => el.kind === 'shape' && el.shapeVariant !== 'extracted-vector'
  );
  const firstSelectedShape =
    (selectedElements.find(
      (el) => el.kind === 'shape' && el.shapeVariant !== 'extracted-vector'
    ) as EditableShapeObject | undefined) || null;

  const getNextTopZ = () => elements.reduce((max, el) => Math.max(max, el.zIndex), 10) + 1;

  const updateSelectedElements = (updater: (el: EditablePageElement) => EditablePageElement) => {
    if (selectedIds.length === 0) return;
    onCommitElementsChange(
      elements.map((el) =>
        selectedIdSet.has(el.id) && !el.isDeleted ? { ...updater(el), isModified: true } : el
      )
    );
  };

  const handleReplaceSelectedImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedElement || selectedElement.kind !== 'image') return;
    const { dataUrl, aspect } = await readImageFileAsDataUrl(file, t.directEditErrInvalidImage);
    updateSelectedElements((el) =>
      el.kind === 'image'
        ? {
            ...el,
            dataUrl,
            intrinsicAspect: aspect,
            label: file.name,
          }
        : el
    );
  };

  const handleDuplicateSelected = () => {
    if (selectedElements.length === 0) return;
    const { nextElements, newIds } = duplicateDirectEditElements(elements, selectedIds);
    onCommitElementsChange(nextElements);
    onSelectIds(newIds);
  };

  const handleDeleteSelected = () => {
    if (selectedElements.length === 0) return;
    onCommitElementsChange(deleteDirectEditElements(elements, selectedIds));
    onSelectIds([]);
    onEditTextId(null);
  };

  const handleShiftZOrder = (delta: 'front' | 'back') => {
    if (selectedElements.length === 0) return;
    const targetZ =
      delta === 'front'
        ? getNextTopZ()
        : Math.max(1, elements.reduce((min, el) => Math.min(min, el.zIndex), 10) - 1);
    updateSelectedElements((el) => ({ ...el, zIndex: targetZ }));
  };

  const handleAlign = (mode: DirectEditAlignMode) => {
    if (selectedElements.length === 0) return;
    onCommitElementsChange(alignDirectEditElements(elements, selectedIds, mode));
  };

  const handleDistribute = (axis: DirectEditDistributeAxis) => {
    if (selectedElements.length < 3) return;
    onCommitElementsChange(distributeDirectEditElements(elements, selectedIds, axis));
  };

  const handleMatchSize = (dim: 'width' | 'height') => {
    if (selectedElements.length < 2) return;
    onCommitElementsChange(matchDirectEditElementsSize(elements, selectedIds, dim));
  };

  return (
    <aside className="calm-right-inspector" aria-label={t.viewerInspector}>
      <input
        ref={replaceImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={handleReplaceSelectedImage}
      />

      <div className="calm-inspector-head">
        <div className="calm-inspector-title">
          <SlidersHorizontal size={14} />
          <strong>{t.viewerInspector}</strong>
          {selectedElements.length > 0 && (
            <span className="mini-badge">
              {selectedElements.length}
            </span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onClose}
          title={t.directEditCloseInspector}
          aria-label={t.directEditCloseInspector}
        >
          <X size={14} />
        </button>
      </div>

      <div className="calm-inspector-body">
        {!selectedElement ? (
          <div className="calm-inspector-empty">
            <p>{t.inspectorNoSelection}</p>
            {onOpenFontVault && (
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={onOpenFontVault}
              >
                <FileType size={13} />
                <span>{t.featFontVaultTitle}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {hasSelectedText && firstSelectedText && (
              <div className="calm-inspector-section">
                <div className="calm-inspector-sec-head">
                  <span>{t.inspectorTypography}</span>
                  {onOpenFontVault && (
                    <button
                      type="button"
                      className="calm-inline-link"
                      onClick={onOpenFontVault}
                    >
                      {t.fontVaultBtn} ({vaultFonts.length})
                    </button>
                  )}
                </div>

                <select
                  value={
                    firstSelectedText.customFontId
                      ? `custom:${firstSelectedText.customFontId}`
                      : firstSelectedText.fontFamily
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.startsWith('custom:')) {
                      const fontId = val.slice('custom:'.length);
                      const chosen = vaultFonts.find((f) => f.id === fontId);
                      if (chosen) void ensureVaultFontBytes(chosen);
                      updateSelectedElements((el) =>
                        el.kind === 'text' ? { ...el, customFontId: fontId } : el
                      );
                    } else {
                      updateSelectedElements((el) =>
                        el.kind === 'text'
                          ? {
                              ...el,
                              fontFamily: val as EditFontFamily,
                              customFontId: undefined,
                            }
                          : el
                      );
                    }
                  }}
                  className="calm-inspector-select"
                  title={t.featFontVaultTitle}
                >
                  <optgroup label={t.fontVaultStandardGroup}>
                    <option value="sans">{t.directEditFontSans}</option>
                    <option value="serif">{t.directEditFontSerif}</option>
                    <option value="mono">{t.directEditFontMono}</option>
                  </optgroup>
                  {vaultFonts.length > 0 && (
                    <optgroup label={t.fontVaultCustomGroup}>
                      {vaultFonts.map((vf) => (
                        <option key={vf.id} value={`custom:${vf.id}`}>
                          {vf.displayName} ({vf.format.toUpperCase()})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>

                <div className="calm-inspector-row-2">
                  <label className="calm-field-mini">
                    <span>{t.directEditSizePt}</span>
                    <input
                      type="number"
                      min={6}
                      max={96}
                      step={0.5}
                      value={firstSelectedText.fontSizePt}
                      onChange={(e) =>
                        updateSelectedElements((el) =>
                          el.kind === 'text'
                            ? { ...el, fontSizePt: Math.max(6, Number(e.target.value) || 12) }
                            : el
                        )
                      }
                      className="calm-inspector-input"
                    />
                  </label>

                  <label className="calm-field-mini">
                    <span>{t.directEditColor}</span>
                    <input
                      type="color"
                      value={firstSelectedText.colorHex}
                      onChange={(e) =>
                        updateSelectedElements((el) =>
                          el.kind === 'text' ? { ...el, colorHex: e.target.value } : el
                        )
                      }
                      className="calm-inspector-color"
                    />
                  </label>
                </div>

                <div className="calm-inspector-btn-strip">
                  <button
                    type="button"
                    className={`btn btn-ghost btn-icon ${
                      firstSelectedText.bold ? 'active-text-layer' : ''
                    }`}
                    onClick={() => {
                      const nextBold = !firstSelectedText.bold;
                      updateSelectedElements((el) =>
                        el.kind === 'text' ? { ...el, bold: nextBold } : el
                      );
                    }}
                    title={t.directEditBold}
                  >
                    <Bold size={14} />
                  </button>
                  <button
                    type="button"
                    className={`btn btn-ghost btn-icon ${
                      firstSelectedText.italic ? 'active-text-layer' : ''
                    }`}
                    onClick={() => {
                      const nextItalic = !firstSelectedText.italic;
                      updateSelectedElements((el) =>
                        el.kind === 'text' ? { ...el, italic: nextItalic } : el
                      );
                    }}
                    title={t.directEditItalic}
                  >
                    <Italic size={14} />
                  </button>
                  <div className="toolbar-divider" />
                  <button
                    type="button"
                    className={`btn btn-ghost btn-icon ${
                      firstSelectedText.align === 'left' ? 'active-text-layer' : ''
                    }`}
                    onClick={() =>
                      updateSelectedElements((el) =>
                        el.kind === 'text' ? { ...el, align: 'left' } : el
                      )
                    }
                    title={t.directEditAlignTextLeft}
                  >
                    <AlignLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className={`btn btn-ghost btn-icon ${
                      firstSelectedText.align === 'center' ? 'active-text-layer' : ''
                    }`}
                    onClick={() =>
                      updateSelectedElements((el) =>
                        el.kind === 'text' ? { ...el, align: 'center' } : el
                      )
                    }
                    title={t.directEditAlignTextCenter}
                  >
                    <AlignCenter size={14} />
                  </button>
                  <button
                    type="button"
                    className={`btn btn-ghost btn-icon ${
                      firstSelectedText.align === 'right' ? 'active-text-layer' : ''
                    }`}
                    onClick={() =>
                      updateSelectedElements((el) =>
                        el.kind === 'text' ? { ...el, align: 'right' } : el
                      )
                    }
                    title={t.directEditAlignTextRight}
                  >
                    <AlignRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {selectedElements.length === 1 && selectedElement.kind === 'image' && (
              <div className="calm-inspector-section">
                <div className="calm-inspector-sec-head">
                  <span>{t.directEditImageHeading}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => replaceImageInputRef.current?.click()}
                  style={{ width: '100%' }}
                >
                  <ImageUp size={13} />
                  <span>{t.directEditReplaceImage}</span>
                </button>
              </div>
            )}

            {hasSelectedEditableShape && firstSelectedShape && (
              <div className="calm-inspector-section">
                <div className="calm-inspector-sec-head">
                  <span>{t.inspectorShapeStyle}</span>
                </div>
                <div className="calm-inspector-row-2">
                  <label className="calm-field-mini">
                    <span>{t.directEditShapeFill}</span>
                    <input
                      type="color"
                      value={
                        firstSelectedShape.fillHex === 'transparent'
                          ? '#facc15'
                          : firstSelectedShape.fillHex
                      }
                      onChange={(e) =>
                        updateSelectedElements((el) =>
                          el.kind === 'shape' ? { ...el, fillHex: e.target.value } : el
                        )
                      }
                      className="calm-inspector-color"
                    />
                  </label>
                  <label className="calm-field-mini">
                    <span>{t.directEditShapeBorder}</span>
                    <input
                      type="color"
                      value={
                        firstSelectedShape.strokeHex === 'transparent'
                          ? '#2563eb'
                          : firstSelectedShape.strokeHex
                      }
                      onChange={(e) =>
                        updateSelectedElements((el) =>
                          el.kind === 'shape'
                            ? {
                                ...el,
                                strokeHex: e.target.value,
                                strokeWidthPt: Math.max(1, el.strokeWidthPt),
                              }
                            : el
                        )
                      }
                      className="calm-inspector-color"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="calm-inspector-section">
              <div className="calm-inspector-sec-head">
                <span>{t.inspectorArrange}</span>
              </div>

              <div className="calm-inspector-align-grid">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleAlign('left')}
                  title={
                    selectedElements.length >= 2
                      ? t.directEditAlignLeftEdges
                      : t.directEditAlignPageLeft
                  }
                >
                  <AlignStartVertical size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleAlign('center-h')}
                  title={
                    selectedElements.length >= 2
                      ? t.directEditAlignCenterH
                      : t.directEditCenterHorizontally
                  }
                >
                  <AlignCenterVertical size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleAlign('right')}
                  title={
                    selectedElements.length >= 2
                      ? t.directEditAlignRightEdges
                      : t.directEditAlignPageRight
                  }
                >
                  <AlignEndVertical size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleAlign('top')}
                  title={
                    selectedElements.length >= 2
                      ? t.directEditAlignTopEdges
                      : t.directEditAlignPageTop
                  }
                >
                  <AlignStartHorizontal size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleAlign('center-v')}
                  title={
                    selectedElements.length >= 2
                      ? t.directEditAlignCenterV
                      : t.directEditCenterVertically
                  }
                >
                  <AlignCenterHorizontal size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleAlign('bottom')}
                  title={
                    selectedElements.length >= 2
                      ? t.directEditAlignBottomEdges
                      : t.directEditAlignPageBottom
                  }
                >
                  <AlignEndHorizontal size={13} />
                </button>
              </div>

              {selectedElements.length >= 2 && (
                <div className="calm-inspector-btn-strip">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => handleMatchSize('width')}
                    title={t.directEditMatchWidth}
                  >
                    =W
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => handleMatchSize('height')}
                    title={t.directEditMatchHeight}
                  >
                    =H
                  </button>
                  {selectedElements.length >= 3 && (
                    <>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => handleDistribute('horizontal')}
                        title={t.directEditDistributeH}
                      >
                        <AlignHorizontalSpaceAround size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => handleDistribute('vertical')}
                        title={t.directEditDistributeV}
                      >
                        <AlignVerticalSpaceAround size={13} />
                      </button>
                    </>
                  )}
                </div>
              )}

              <label className="calm-inspector-slider">
                <div className="calm-inspector-slider-head">
                  <span>{t.directEditOpacity}</span>
                  <strong>{Math.round(selectedElement.opacity * 100)}%</strong>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  step={5}
                  value={Math.round(selectedElement.opacity * 100)}
                  onChange={(e) =>
                    updateSelectedElements((el) => ({
                      ...el,
                      opacity: Number(e.target.value) / 100,
                    }))
                  }
                />
              </label>

              <div className="calm-inspector-btn-strip">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() =>
                    updateSelectedElements((el) => ({
                      ...el,
                      rotationDeg: (el.rotationDeg + 90) % 360,
                    }))
                  }
                  title={t.directEditRotate90}
                >
                  <RotateCw size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleShiftZOrder('front')}
                  title={t.directEditBringToFront}
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleShiftZOrder('back')}
                  title={t.directEditSendToBack}
                >
                  <ArrowDown size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={handleDuplicateSelected}
                  title={t.directEditDuplicate}
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon danger-text"
                  onClick={handleDeleteSelected}
                  title={t.directEditDelete}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};

type PointerTransformState =
  | {
      mode: 'move-multi';
      movingIds: string[];
      startClientX: number;
      startClientY: number;
      origPositions: Record<string, { x: number; y: number }>;
      origBounds: PercentRect;
      preDragSnapshot: EditablePageElement[];
      hasMoved: boolean;
    }
  | {
      mode: 'resize';
      id: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      lockAspect: number | null;
      preDragSnapshot: EditablePageElement[];
      hasMoved: boolean;
    }
  | {
      mode: 'marquee';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      additive: boolean;
      baseIds: string[];
    }
  | null;

export const DirectEditSurface: React.FC<DirectEditSurfaceProps> = ({
  pageWidthPt,
  pageHeightPt,
  zoom,
  elements,
  selectedIds,
  editingTextId,
  onSelectIds,
  onEditTextId,
  onChangeElements,
  onCommitElementsChange,
  onPushEditSnapshot,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  vaultFonts = [],
}) => {
  const { t } = useUiPreferences();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<PointerTransformState>(null);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});
  const textEditCapturedForIdRef = useRef<string | null>(null);

  const selectedIdSet = new Set(selectedIds);
  const selectedElements = elements.filter((el) => selectedIdSet.has(el.id) && !el.isDeleted);
  const multiBounds =
    selectedElements.length >= 2 ? computeDirectEditBounds(selectedElements) : null;

  useEffect(() => {
    if (!editingTextId) {
      textEditCapturedForIdRef.current = null;
    }
  }, [editingTextId]);

  useEffect(() => {
    if (!dragState) return;

    const onPointerMove = (e: PointerEvent) => {
      const surf = surfaceRef.current;
      if (!surf) return;
      const rect = surf.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      if (dragState.mode === 'marquee') {
        const cx = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
        const cy = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
        setDragState((prev) => (prev && prev.mode === 'marquee' ? { ...prev, curX: cx, curY: cy } : prev));
        const rx = Math.min(dragState.startX, cx);
        const ry = Math.min(dragState.startY, cy);
        const rw = Math.abs(cx - dragState.startX);
        const rh = Math.abs(cy - dragState.startY);
        if (rw > 0.8 || rh > 0.8) {
          const hits = findDirectEditElementsInMarquee(elements, {
            x: rx,
            y: ry,
            width: rw,
            height: rh,
          });
          onSelectIds(
            dragState.additive ? Array.from(new Set([...dragState.baseIds, ...hits])) : hits
          );
        }
        return;
      }

      const dxPct = ((e.clientX - dragState.startClientX) / rect.width) * 100;
      const dyPct = ((e.clientY - dragState.startClientY) / rect.height) * 100;

      if (dragState.mode === 'move-multi') {
        const moveSet = new Set(dragState.movingIds);
        const others = elements.filter((el) => !moveSet.has(el.id) && !el.isDeleted);
        const candidateBox: PercentRect = {
          x: dragState.origBounds.x + dxPct,
          y: dragState.origBounds.y + dyPct,
          width: dragState.origBounds.width,
          height: dragState.origBounds.height,
        };
        const snap = e.altKey
          ? { dxSnap: 0, dySnap: 0, guideX: undefined, guideY: undefined }
          : computeDirectEditSnap(candidateBox, others, 0.85);
        setSnapGuides({ x: snap.guideX, y: snap.guideY });

        const finalDx = dxPct + snap.dxSnap;
        const finalDy = dyPct + snap.dySnap;
        if (!dragState.hasMoved && (Math.abs(finalDx) > 0.08 || Math.abs(finalDy) > 0.08)) {
          setDragState((prev) =>
            prev && prev.mode === 'move-multi' ? { ...prev, hasMoved: true } : prev
          );
        }

        onChangeElements(
          elements.map((el) => {
            const orig = dragState.origPositions[el.id];
            if (!orig) return el;
            return {
              ...el,
              xPercent: Math.max(0, Math.min(98, orig.x + finalDx)),
              yPercent: Math.max(0, Math.min(98, orig.y + finalDy)),
              isModified: true,
            };
          })
        );
      } else if (dragState.mode === 'resize') {
        const nw = Math.max(4, Math.min(100 - dragState.origX, dragState.origW + dxPct));
        let nh = Math.max(2.5, Math.min(100 - dragState.origY, dragState.origH + dyPct));
        if (dragState.lockAspect !== null) {
          const pageAspect = pageWidthPt / Math.max(1, pageHeightPt);
          nh = Math.max(2.5, (nw * pageAspect) / Math.max(0.15, dragState.lockAspect));
        }
        if (!dragState.hasMoved && (Math.abs(nw - dragState.origW) > 0.1 || Math.abs(nh - dragState.origH) > 0.1)) {
          setDragState((prev) =>
            prev && prev.mode === 'resize' ? { ...prev, hasMoved: true } : prev
          );
        }
        onChangeElements(
          elements.map((el) =>
            el.id === dragState.id
              ? { ...el, widthPercent: nw, heightPercent: nh, isModified: true }
              : el
          )
        );
      }
    };

    const onPointerUp = () => {
      if (
        (dragState.mode === 'move-multi' || dragState.mode === 'resize') &&
        dragState.hasMoved
      ) {
        onPushEditSnapshot(dragState.preDragSnapshot);
      }
      setSnapGuides({});
      setDragState(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragState, elements, pageWidthPt, pageHeightPt]);

  // Capture-phase keyboard shortcuts for Direct Edit (Ctrl+Z/Y, Ctrl+A, Ctrl+D, Del, Arrow Nudge, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTextInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        if (editingTextId) {
          onEditTextId(null);
        } else if (selectedIds.length > 0) {
          onSelectIds([]);
        }
        return;
      }

      if (isTextInput || editingTextId) return;

      const mod = e.ctrlKey || e.metaKey;
      const lower = e.key.toLowerCase();

      if (mod && lower === 'z' && !e.shiftKey) {
        if (canUndo) {
          e.preventDefault();
          e.stopPropagation();
          onUndo();
        }
        return;
      }
      if ((mod && lower === 'y') || (mod && e.shiftKey && lower === 'z')) {
        if (canRedo) {
          e.preventDefault();
          e.stopPropagation();
          onRedo();
        }
        return;
      }
      if (mod && lower === 'a') {
        e.preventDefault();
        e.stopPropagation();
        onSelectIds(elements.filter((el) => !el.isDeleted).map((el) => el.id));
        return;
      }
      if (mod && lower === 'd' && selectedIds.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        const { nextElements, newIds } = duplicateDirectEditElements(elements, selectedIds);
        onCommitElementsChange(nextElements);
        onSelectIds(newIds);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        onCommitElementsChange(deleteDirectEditElements(elements, selectedIds));
        onSelectIds([]);
        return;
      }
      if (
        !mod &&
        selectedIds.length > 0 &&
        (e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? 1.5 : 0.25;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        onCommitElementsChange(translateDirectEditElements(elements, selectedIds, dx, dy));
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    selectedIds,
    editingTextId,
    elements,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    onCommitElementsChange,
    onSelectIds,
    onEditTextId,
  ]);

  const cssFontFamily = (fam: EditFontFamily, customFontId?: string) =>
    resolveLiveCssFontFamily(fam, customFontId, vaultFonts);

  const dirtyMasks = elements.filter(
    (el) => el.isOriginalPdfObject && (el.isModified || el.isDeleted)
  );
  const visibleElements = elements
    .filter((el) => !el.isDeleted)
    .sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div
      ref={surfaceRef}
      className="direct-edit-surface"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        const surf = surfaceRef.current;
        if (!surf) return;
        const rect = surf.getBoundingClientRect();
        const sx = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
        const sy = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));
        onEditTextId(null);
        if (!e.shiftKey) {
          onSelectIds([]);
        }
        setDragState({
          mode: 'marquee',
          startX: sx,
          startY: sy,
          curX: sx,
          curY: sy,
          additive: e.shiftKey,
          baseIds: e.shiftKey ? selectedIds : [],
        });
      }}
    >
      {/* Smart Magenta Alignment Crosshair Guides while Dragging */}
      {snapGuides.x !== undefined && (
        <div
          className="direct-edit-snap-v"
          style={{ left: `${snapGuides.x}%` }}
          aria-hidden="true"
        />
      )}
      {snapGuides.y !== undefined && (
        <div
          className="direct-edit-snap-h"
          style={{ top: `${snapGuides.y}%` }}
          aria-hidden="true"
        />
      )}

      {/* Rubber-Band Marquee Selection Box */}
      {dragState?.mode === 'marquee' && (
        <div
          className="direct-edit-marquee"
          style={{
            left: `${Math.min(dragState.startX, dragState.curX)}%`,
            top: `${Math.min(dragState.startY, dragState.curY)}%`,
            width: `${Math.abs(dragState.curX - dragState.startX)}%`,
            height: `${Math.abs(dragState.curY - dragState.startY)}%`,
          }}
        />
      )}

      {/* Unified Multi-Selection Bounding Box */}
      {multiBounds && (
        <div
          className="direct-edit-multi-bounds"
          style={{
            left: `${multiBounds.x}%`,
            top: `${multiBounds.y}%`,
            width: `${multiBounds.width}%`,
            height: `${multiBounds.height}%`,
          }}
        >
          <span className="direct-edit-multi-pill">
            {selectedElements.length} {t.editSelectedCount}
          </span>
        </div>
      )}

      {dirtyMasks.map((m) => (
        <div
          key={`mask-${m.id}`}
          className="original-footprint-mask"
          style={{
            left: `${Math.max(0, m.origXPercent - 0.25)}%`,
            top: `${Math.max(0, m.origYPercent - 0.2)}%`,
            width: `${m.origWidthPercent + 0.5}%`,
            height: `${m.origHeightPercent + 0.4}%`,
            backgroundColor: `rgb(${Math.round(m.origBgRgb[0] * 255)}, ${Math.round(
              m.origBgRgb[1] * 255
            )}, ${Math.round(m.origBgRgb[2] * 255)})`,
          }}
        />
      ))}

      {visibleElements.map((el) => {
        const isSelected = selectedIdSet.has(el.id);
        const isSingleSelected = isSelected && selectedIds.length === 1;
        const isEditingText = editingTextId === el.id && el.kind === 'text';
        const showLiveContent = !el.isOriginalPdfObject || el.isModified || isEditingText;

        return (
          <div
            key={el.id}
            className={`editable-obj-box kind-${el.kind} ${isSelected ? 'selected' : ''} ${
              showLiveContent ? 'live-rendered' : 'untouched-outline'
            }`}
            style={{
              left: `${el.xPercent}%`,
              top: `${el.yPercent}%`,
              width: `${el.widthPercent}%`,
              minHeight: `${el.heightPercent}%`,
              height: el.kind === 'text' && showLiveContent ? 'auto' : `${el.heightPercent}%`,
              zIndex: isSelected ? 999 : el.zIndex,
              transform: el.rotationDeg ? `rotate(${el.rotationDeg}deg)` : undefined,
              opacity: showLiveContent ? el.opacity : 1,
            }}
            onClick={(e) => {
              e.stopPropagation();
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onSelectIds([el.id]);
              if (el.kind === 'text') {
                onEditTextId(el.id);
              }
            }}
            onPointerDown={(e) => {
              if (isEditingText) return;
              e.stopPropagation();

              if (e.shiftKey) {
                onEditTextId(null);
                if (selectedIdSet.has(el.id)) {
                  onSelectIds(selectedIds.filter((id) => id !== el.id));
                } else {
                  onSelectIds([...selectedIds, el.id]);
                }
                return;
              }

              // Keep full multi-selection when dragging an already-selected member!
              const activeMoveIds =
                selectedIdSet.has(el.id) && selectedIds.length > 1 ? selectedIds : [el.id];
              onSelectIds(activeMoveIds);
              onEditTextId(null);

              const movingEls = elements.filter(
                (item) => activeMoveIds.includes(item.id) && !item.isDeleted
              );
              const origBounds = computeDirectEditBounds(movingEls);
              if (!origBounds) return;

              const origPositions: Record<string, { x: number; y: number }> = {};
              for (const mEl of movingEls) {
                origPositions[mEl.id] = { x: mEl.xPercent, y: mEl.yPercent };
              }

              setDragState({
                mode: 'move-multi',
                movingIds: activeMoveIds,
                startClientX: e.clientX,
                startClientY: e.clientY,
                origPositions,
                origBounds,
                preDragSnapshot: cloneEditableElements(elements),
                hasMoved: false,
              });
            }}
          >
            {el.kind === 'text' && isEditingText && (
              <textarea
                autoFocus
                value={el.text}
                onChange={(e) => {
                  if (textEditCapturedForIdRef.current !== el.id) {
                    textEditCapturedForIdRef.current = el.id;
                    onPushEditSnapshot(cloneEditableElements(elements));
                  }
                  onChangeElements(
                    elements.map((cur) =>
                      cur.id === el.id && cur.kind === 'text'
                        ? { ...cur, text: e.target.value, isModified: true }
                        : cur
                    )
                  );
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="inline-pdf-textarea"
                style={{
                  fontFamily: cssFontFamily(el.fontFamily, el.customFontId),
                  fontSize: `${el.fontSizePt * zoom}px`,
                  fontWeight: el.bold ? 700 : 400,
                  fontStyle: el.italic ? 'italic' : 'normal',
                  lineHeight: el.lineHeightRatio,
                  textAlign: el.align,
                  color: el.colorHex,
                  backgroundColor: `rgba(${Math.round(el.origBgRgb[0] * 255)}, ${Math.round(
                    el.origBgRgb[1] * 255
                  )}, ${Math.round(el.origBgRgb[2] * 255)}, 0.96)`,
                }}
                rows={Math.max(1, el.text.split('\n').length)}
              />
            )}

            {el.kind === 'text' && !isEditingText && showLiveContent && (
              <div
                className="live-pdf-text-render"
                style={{
                  fontFamily: cssFontFamily(el.fontFamily, el.customFontId),
                  fontSize: `${el.fontSizePt * zoom}px`,
                  fontWeight: el.bold ? 700 : 400,
                  fontStyle: el.italic ? 'italic' : 'normal',
                  lineHeight: el.lineHeightRatio,
                  textAlign: el.align,
                  color: el.colorHex,
                }}
              >
                {el.text}
              </div>
            )}

            {el.kind === 'image' && showLiveContent && (
              <img
                src={el.dataUrl}
                alt={el.label}
                className="live-pdf-img-render"
                draggable={false}
              />
            )}

            {el.kind === 'shape' &&
              showLiveContent &&
              (el.shapeVariant === 'extracted-vector' && el.snapshotDataUrl ? (
                <img
                  src={el.snapshotDataUrl}
                  alt={t.directEditVectorAlt}
                  className="live-pdf-img-render"
                  draggable={false}
                />
              ) : (
                <div
                  className="live-pdf-shape-render"
                  style={{
                    backgroundColor: el.fillHex === 'transparent' ? 'transparent' : el.fillHex,
                    border:
                      el.strokeHex !== 'transparent' && el.strokeWidthPt > 0
                        ? `${Math.max(1, el.strokeWidthPt * zoom)}px solid ${el.strokeHex}`
                        : 'none',
                  }}
                />
              ))}

            {isSingleSelected && !isEditingText && (
              <>
                {el.kind === 'text' && (
                  <button
                    type="button"
                    className="quick-edit-text-pill"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditTextId(el.id);
                    }}
                  >
                    {t.directEditQuickEditText}
                  </button>
                )}

                <div
                  className="sig-resize-handle"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragState({
                      mode: 'resize',
                      id: el.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: el.xPercent,
                      origY: el.yPercent,
                      origW: el.widthPercent,
                      origH: el.heightPercent,
                      lockAspect: el.kind === 'image' && !e.shiftKey ? el.intrinsicAspect : null,
                      preDragSnapshot: cloneEditableElements(elements),
                      hasMoved: false,
                    });
                  }}
                  title={
                    el.kind === 'image'
                      ? t.directEditResizeImageTitle
                      : t.directEditResizeBoxTitle
                  }
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};
