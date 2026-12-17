import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Download,
  Eraser,
  FileSpreadsheet,
  Flame,
  Hash,
  Hexagon,
  ListChecks,
  Plus,
  Ruler,
  Spline,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BlueprintMeasurementItem,
  CountCategoryDef,
  MeasurementPoint,
  MeasurementToolKind,
  MeasurementUnit,
  PageMeta,
  PageScaleCalibration,
} from '../types/pdf';
import {
  DEFAULT_PAGE_CALIBRATION,
  SCALE_PRESETS,
  buildTakeoffSummary,
  computeMeasurementMetrics,
  convertCalibrationUnit,
  createCalibrationFromTwoPoints,
  exportTakeoffToCsvBytes,
  exportTakeoffToXlsxBytes,
  formatArea,
  formatLength,
  getCountPinNumber,
  pointPercentToPt,
  snapPointOrtho,
  type ScalePresetDef,
} from '../services/measurementEngine';
import { useUiPreferences } from '../i18n/I18nContext';
import type { UiDictionary } from '../i18n/translations';

const MEASURE_SWATCHES = ['#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
const MEASUREMENT_UNITS: readonly MeasurementUnit[] = ['m', 'cm', 'mm', 'ft', 'in'];

function getScalePresetLabel(preset: ScalePresetDef, t: UiDictionary): string {
  switch (preset.id) {
    case '1:100':
      return t.measureScalePreset1to100;
    case '1:50':
      return t.measureScalePreset1to50;
    case '1:200':
      return t.measureScalePreset1to200;
    case '1:500':
      return t.measureScalePreset1to500;
    case '1:20':
      return t.measureScalePreset1to20;
    case '1:1-mm':
      return t.measureScalePreset1to1Mm;
    case '1/4-in':
      return t.measureScalePresetQuarterIn;
    case '1/8-in':
      return t.measureScalePresetEighthIn;
    case '1/2-in':
      return t.measureScalePresetHalfIn;
    case '1in-10ft':
      return t.measureScalePresetOneIn10Ft;
    case '1:1-in':
      return t.measureScalePreset1to1In;
    default:
      return preset.label;
  }
}

function getCountCategoryLabel(categoryId: string, fallbackName: string, t: UiDictionary): string {
  switch (categoryId) {
    case 'cat-outlets':
      return t.measureCatOutlets;
    case 'cat-lights':
      return t.measureCatLights;
    case 'cat-doors':
      return t.measureCatDoors;
    case 'cat-windows':
      return t.measureCatWindows;
    case 'cat-sprinklers':
      return t.measureCatSprinklers;
    case 'cat-fixtures':
      return t.measureCatFixtures;
    default:
      return fallbackName;
  }
}

function triggerDownload(bytes: Uint8Array, fileName: string, mime: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ============================================================================
 * 1. MeasurementRibbon — Top Engineering Scale & Tool Bar
 * ========================================================================== */
interface MeasurementRibbonProps {
  pageIndex: number;
  pageCount: number;
  activeTool: MeasurementToolKind;
  onChangeTool: (tool: MeasurementToolKind) => void;
  calibration: PageScaleCalibration;
  onChangePageCalibration: (cal: PageScaleCalibration, applyAllPages?: boolean) => void;
  activeColor: string;
  onChangeActiveColor: (hex: string) => void;
  countCategories: CountCategoryDef[];
  activeCategoryId: string;
  onChangeActiveCategoryId: (id: string) => void;
  onAddCountCategory: (name: string, colorHex: string) => void;
  measurementsCount: number;
  isTakeoffOpen: boolean;
  onToggleTakeoff: () => void;
  onExportCsv: () => void;
  onExportXlsx: () => void;
  onClearPageMeasurements: () => void;
  onBurnToPdf: () => void;
}

export const MeasurementRibbon: React.FC<MeasurementRibbonProps> = ({
  pageCount,
  activeTool,
  onChangeTool,
  calibration,
  onChangePageCalibration,
  activeColor,
  onChangeActiveColor,
  countCategories,
  activeCategoryId,
  onChangeActiveCategoryId,
  onAddCountCategory,
  measurementsCount,
  isTakeoffOpen,
  onToggleTakeoff,
  onExportCsv,
  onExportXlsx,
  onClearPageMeasurements,
  onBurnToPdf,
}) => {
  const { t, fmt } = useUiPreferences();
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const matchedPresetId = useMemo(() => {
    if (calibration.isCustomCalibrated) return '__custom__';
    const found = SCALE_PRESETS.find(
      (p) =>
        p.unit === calibration.unit &&
        Math.abs(p.unitsPerPoint - calibration.unitsPerPoint) / Math.max(1e-9, p.unitsPerPoint) <
          0.005
    );
    return found ? found.id : '__custom__';
  }, [calibration]);

  return (
    <div className="direct-edit-ribbon measure-ribbon">
      <div className="edit-ribbon-tools">
        {/* Measurement Tool Pills */}
        <div className="inspector-group">
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${activeTool === 'calibrate' ? 'active-measure-tool' : ''}`}
            onClick={() => onChangeTool('calibrate')}
            title={t.measureToolCalibrateTitle}
          >
            <Compass size={14} />
            <span>{t.measureToolCalibrate}</span>
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${activeTool === 'distance' ? 'active-measure-tool' : ''}`}
            onClick={() => onChangeTool('distance')}
            title={t.measureToolLengthTitle}
          >
            <Ruler size={14} />
            <span>{t.measureToolLength}</span>
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${activeTool === 'area' ? 'active-measure-tool' : ''}`}
            onClick={() => onChangeTool('area')}
            title={t.measureToolAreaTitle}
          >
            <Hexagon size={14} />
            <span>{t.measureToolArea}</span>
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${activeTool === 'perimeter' ? 'active-measure-tool' : ''}`}
            onClick={() => onChangeTool('perimeter')}
            title={t.measureToolPathTitle}
          >
            <Spline size={14} />
            <span>{t.measureToolPath}</span>
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${activeTool === 'angle' ? 'active-measure-tool' : ''}`}
            onClick={() => onChangeTool('angle')}
            title={t.measureToolAngleTitle}
          >
            <span style={{ fontWeight: 800, fontSize: 13 }}>∠</span>
            <span>{t.measureToolAngle}</span>
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${activeTool === 'count' ? 'active-measure-tool' : ''}`}
            onClick={() => onChangeTool('count')}
            title={t.measureToolCountTitle}
          >
            <Hash size={14} />
            <span>{t.measureToolCount}</span>
          </button>
        </div>

        {/* Scale & Unit Selector */}
        <div className="inspector-group">
          <select
            className="measure-scale-select"
            value={matchedPresetId}
            onChange={(e) => {
              const id = e.target.value;
              if (id === '__custom__') {
                onChangeTool('calibrate');
                return;
              }
              const preset = SCALE_PRESETS.find((p) => p.id === id);
              if (preset) {
                onChangePageCalibration(
                  {
                    unit: preset.unit,
                    unitsPerPoint: preset.unitsPerPoint,
                    label: preset.label,
                    isCustomCalibrated: false,
                  },
                  false
                );
              }
            }}
            title={t.measureScalePresetTitle}
          >
            {calibration.isCustomCalibrated && (
              <option value="__custom__">
                ★{' '}
                {calibration.refKnownValue != null
                  ? fmt(t.measureScaleCustomLabel, {
                      value: formatLength(calibration.refKnownValue, calibration.unit),
                    })
                  : calibration.label}
              </option>
            )}
            <optgroup label={t.measureScaleGroupMetric}>
              {SCALE_PRESETS.filter((p) => p.group === 'Metric').map((p) => (
                <option key={p.id} value={p.id}>
                  {getScalePresetLabel(p, t)}
                </option>
              ))}
            </optgroup>
            <optgroup label={t.measureScaleGroupImperial}>
              {SCALE_PRESETS.filter((p) => p.group === 'Imperial').map((p) => (
                <option key={p.id} value={p.id}>
                  {getScalePresetLabel(p, t)}
                </option>
              ))}
            </optgroup>
          </select>

          <select
            className="measure-unit-select"
            value={calibration.unit}
            onChange={(e) =>
              onChangePageCalibration(
                convertCalibrationUnit(calibration, e.target.value as MeasurementUnit),
                false
              )
            }
            title={t.measureUnitSelectTitle}
          >
            {MEASUREMENT_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          {pageCount > 1 && (
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => onChangePageCalibration(calibration, true)}
              title={t.measureAllPagesTitle}
            >
              {t.measureAllPagesBtn}
            </button>
          )}
        </div>

        {/* Active Count Category Selector OR Vector Color Swatches */}
        {activeTool === 'count' ? (
          <div className="inspector-group">
            <select
              className="measure-cat-select"
              value={activeCategoryId}
              onChange={(e) => onChangeActiveCategoryId(e.target.value)}
              title={t.measureCountCatSelectTitle}
            >
              {countCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  ● {getCountCategoryLabel(c.id, c.name, t)}
                </option>
              ))}
            </select>
            {addingCat ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <input
                  type="text"
                  className="mini-text-input"
                  style={{ width: 100 }}
                  placeholder={t.measureNewCatPlaceholder}
                  autoFocus
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newCatName.trim()) {
                      const col =
                        MEASURE_SWATCHES[countCategories.length % MEASURE_SWATCHES.length];
                      onAddCountCategory(newCatName.trim(), col);
                      setNewCatName('');
                      setAddingCat(false);
                    } else if (e.key === 'Escape') {
                      setAddingCat(false);
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-xs"
                  title={t.measureNewCatBtn}
                  aria-label={t.measureNewCatBtn}
                  onClick={() => {
                    if (newCatName.trim()) {
                      const col =
                        MEASURE_SWATCHES[countCategories.length % MEASURE_SWATCHES.length];
                      onAddCountCategory(newCatName.trim(), col);
                      setNewCatName('');
                    }
                    setAddingCat(false);
                  }}
                >
                  <Check size={12} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setAddingCat(true)}
                title={t.measureNewCatTitle}
              >
                <Plus size={13} /> {t.measureNewCatBtn}
              </button>
            )}
          </div>
        ) : (
          <div className="inspector-group">
            {MEASURE_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`measure-color-dot ${activeColor === hex ? 'active' : ''}`}
                style={{ background: hex }}
                onClick={() => onChangeActiveColor(hex)}
                title={fmt(t.measureMarkupColorTitle, { hex })}
              />
            ))}
          </div>
        )}
      </div>

      {/* Right Commit & Export Actions */}
      <div className="edit-ribbon-commit">
        <button
          type="button"
          className={`btn btn-secondary btn-sm ${isTakeoffOpen ? 'active-toggle' : ''}`}
          onClick={onToggleTakeoff}
          title={t.measureTakeoffBtnTitle}
        >
          <ListChecks size={14} />
          <span>{fmt(t.measureTakeoffBtn, { count: measurementsCount })}</span>
        </button>

        {measurementsCount > 0 && (
          <>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onExportCsv}
              title={t.measureExportCsvTitle}
            >
              <Download size={13} />
              <span>CSV</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onExportXlsx}
              title={t.measureExportXlsxTitle}
            >
              <FileSpreadsheet size={13} />
              <span>XLSX</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClearPageMeasurements}
              title={t.measureClearPageTitle}
            >
              <Eraser size={13} />
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onBurnToPdf}
              title={t.measureBurnPdfTitle}
            >
              <Flame size={14} />
              <span>{t.measureBurnPdfBtn}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. MeasurementSurface — Interactive Vector SVG Blueprint Overlay
 * ========================================================================== */
interface MeasurementSurfaceProps {
  pageIndex: number;
  pageWidthPt: number;
  pageHeightPt: number;
  activeTool: MeasurementToolKind;
  calibration: PageScaleCalibration;
  activeColor: string;
  activeCategory: CountCategoryDef;
  allMeasurements: BlueprintMeasurementItem[];
  selectedMeasurementId: string | null;
  onSelectMeasurementId: (id: string | null) => void;
  onAddMeasurement: (item: BlueprintMeasurementItem) => void;
  onUpdateMeasurement: (id: string, patch: Partial<BlueprintMeasurementItem>) => void;
  onDeleteMeasurement: (id: string) => void;
  onFinishTwoPointCalibration: (cal: PageScaleCalibration, applyAllPages: boolean) => void;
}

export const MeasurementSurface: React.FC<MeasurementSurfaceProps> = ({
  pageIndex,
  pageWidthPt,
  pageHeightPt,
  activeTool,
  calibration,
  activeColor,
  activeCategory,
  allMeasurements,
  selectedMeasurementId,
  onSelectMeasurementId,
  onAddMeasurement,
  onDeleteMeasurement,
  onFinishTwoPointCalibration,
}) => {
  const { t, fmt } = useUiPreferences();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draftPoints, setDraftPoints] = useState<MeasurementPoint[]>([]);
  const [cursorPt, setCursorPt] = useState<MeasurementPoint | null>(null);
  const [shiftDown, setShiftDown] = useState<boolean>(false);

  // Pending 2-point calibration popup state
  const [pendingCalLine, setPendingCalLine] = useState<[MeasurementPoint, MeasurementPoint] | null>(
    null
  );
  const [calInputValue, setCalInputValue] = useState<string>('3.50');
  const [calInputUnit, setCalInputUnit] = useState<MeasurementUnit>(calibration.unit);

  const pageItems = useMemo(
    () => allMeasurements.filter((m) => m.pageIndex === pageIndex),
    [allMeasurements, pageIndex]
  );

  // Reset in-progress draft when switching page or tool
  useEffect(() => {
    setDraftPoints([]);
    setPendingCalLine(null);
  }, [pageIndex, activeTool]);

  useEffect(() => {
    setCalInputUnit(calibration.unit);
  }, [calibration.unit]);

  // Keyboard shortcuts: Shift ortho snap, Enter finish polygon/path, Backspace undo vertex, Escape cancel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftDown(true);
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT')) return;

      if (e.key === 'Escape') {
        setDraftPoints([]);
        setPendingCalLine(null);
        onSelectMeasurementId(null);
      } else if (e.key === 'Backspace' && draftPoints.length > 0) {
        e.preventDefault();
        setDraftPoints((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter' && draftPoints.length >= 2) {
        if (activeTool === 'area' && draftPoints.length >= 3) {
          e.preventDefault();
          commitMultiPoint(draftPoints, 'area');
        } else if (activeTool === 'perimeter' && draftPoints.length >= 2) {
          e.preventDefault();
          commitMultiPoint(draftPoints, 'perimeter');
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedMeasurementId) {
        e.preventDefault();
        onDeleteMeasurement(selectedMeasurementId);
        onSelectMeasurementId(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  const commitMultiPoint = (pts: MeasurementPoint[], kind: 'area' | 'perimeter') => {
    const countOfKind = allMeasurements.filter((m) => m.kind === kind).length + 1;
    const created: BlueprintMeasurementItem = {
      id: crypto.randomUUID(),
      pageIndex,
      kind,
      points: pts,
      colorHex: activeColor,
      label:
        kind === 'area'
          ? fmt(t.measureDefaultRoomLabel, { num: countOfKind })
          : fmt(t.measureDefaultPathLabel, { num: countOfKind }),
    };
    onAddMeasurement(created);
    onSelectMeasurementId(created.id);
    setDraftPoints([]);
  };

  const getPointerPoint = (e: React.PointerEvent | React.MouseEvent): MeasurementPoint | null => {
    if (!svgRef.current) return null;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return null;
    const raw: MeasurementPoint = {
      xPercent: Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)),
      yPercent: Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)),
    };
    if (
      (e.shiftKey || shiftDown) &&
      draftPoints.length > 0 &&
      (activeTool === 'distance' ||
        activeTool === 'area' ||
        activeTool === 'perimeter' ||
        activeTool === 'calibrate')
    ) {
      return snapPointOrtho(
        draftPoints[draftPoints.length - 1],
        raw,
        pageWidthPt,
        pageHeightPt
      );
    }
    return raw;
  };

  const handleSurfaceClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (pendingCalLine) return;
    const pt = getPointerPoint(e);
    if (!pt) return;

    if (activeTool === 'count') {
      const nextNum =
        allMeasurements.filter((m) => m.kind === 'count' && m.categoryId === activeCategory.id)
          .length + 1;
      const catDisplay = getCountCategoryLabel(activeCategory.id, activeCategory.name, t);
      onAddMeasurement({
        id: crypto.randomUUID(),
        pageIndex,
        kind: 'count',
        points: [pt],
        colorHex: activeCategory.colorHex,
        label: `${catDisplay} #${nextNum}`,
        categoryId: activeCategory.id,
        categoryName: activeCategory.name,
      });
      return;
    }

    if (activeTool === 'calibrate') {
      if (draftPoints.length === 0) {
        setDraftPoints([pt]);
      } else {
        setPendingCalLine([draftPoints[0], pt]);
        setDraftPoints([]);
      }
      return;
    }

    if (activeTool === 'distance') {
      if (draftPoints.length === 0) {
        setDraftPoints([pt]);
      } else {
        const count = allMeasurements.filter((m) => m.kind === 'distance').length + 1;
        const created: BlueprintMeasurementItem = {
          id: crypto.randomUUID(),
          pageIndex,
          kind: 'distance',
          points: [draftPoints[0], pt],
          colorHex: activeColor,
          label: fmt(t.measureDefaultDimLabel, { num: count }),
        };
        onAddMeasurement(created);
        onSelectMeasurementId(created.id);
        setDraftPoints([]);
      }
      return;
    }

    if (activeTool === 'angle') {
      if (draftPoints.length < 2) {
        setDraftPoints((prev) => [...prev, pt]);
      } else {
        const count = allMeasurements.filter((m) => m.kind === 'angle').length + 1;
        const created: BlueprintMeasurementItem = {
          id: crypto.randomUUID(),
          pageIndex,
          kind: 'angle',
          points: [draftPoints[0], draftPoints[1], pt],
          colorHex: activeColor,
          label: fmt(t.measureDefaultAngleLabel, { num: count }),
        };
        onAddMeasurement(created);
        onSelectMeasurementId(created.id);
        setDraftPoints([]);
      }
      return;
    }

    if (activeTool === 'area') {
      // Snap-close if clicking near first vertex with >= 3 points
      if (draftPoints.length >= 3) {
        const p0 = pointPercentToPt(draftPoints[0], pageWidthPt, pageHeightPt);
        const pc = pointPercentToPt(pt, pageWidthPt, pageHeightPt);
        if (Math.hypot(pc.x - p0.x, pc.y - p0.y) < Math.max(10, pageWidthPt * 0.018)) {
          commitMultiPoint(draftPoints, 'area');
          return;
        }
      }
      setDraftPoints((prev) => [...prev, pt]);
      return;
    }

    if (activeTool === 'perimeter') {
      setDraftPoints((prev) => [...prev, pt]);
    }
  };

  const handleSurfaceDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (activeTool === 'area' && draftPoints.length >= 3) {
      // Remove duplicate last click point from double-click
      const clean =
        draftPoints.length > 3 ? draftPoints.slice(0, -1) : draftPoints;
      commitMultiPoint(clean, 'area');
    } else if (activeTool === 'perimeter' && draftPoints.length >= 2) {
      const clean =
        draftPoints.length > 2 ? draftPoints.slice(0, -1) : draftPoints;
      commitMultiPoint(clean, 'perimeter');
    }
  };

  // Convert normalized point to SVG viewBox (0..pageWidthPt, 0..pageHeightPt)
  const toSvg = (p: MeasurementPoint) => ({
    x: (p.xPercent / 100) * pageWidthPt,
    y: (p.yPercent / 100) * pageHeightPt,
  });

  // Live preview readout during active drawing
  const livePreviewReadout = useMemo(() => {
    if (!cursorPt || draftPoints.length === 0) return '';
    const previewPts = [...draftPoints, cursorPt];
    if (activeTool === 'calibrate') {
      const a = toSvg(draftPoints[0]);
      const b = toSvg(cursorPt);
      const distPt = Math.hypot(b.x - a.x, b.y - a.y);
      return fmt(t.measureHudRefSpan, {
        value: (distPt * calibration.unitsPerPoint).toFixed(2),
        unit: calibration.unit,
        pts: Math.round(distPt),
      });
    }
    if (activeTool === 'distance') {
      const m = computeMeasurementMetrics(
        { id: 'draft', pageIndex, kind: 'distance', points: previewPts, colorHex: activeColor, label: '' },
        calibration,
        pageWidthPt,
        pageHeightPt
      );
      return m.primaryFormatted;
    }
    if (activeTool === 'perimeter') {
      const m = computeMeasurementMetrics(
        { id: 'draft', pageIndex, kind: 'perimeter', points: previewPts, colorHex: activeColor, label: '' },
        calibration,
        pageWidthPt,
        pageHeightPt
      );
      return fmt(t.measureHudPathPreview, { value: m.primaryFormatted });
    }
    if (activeTool === 'area') {
      if (previewPts.length >= 3) {
        const m = computeMeasurementMetrics(
          { id: 'draft', pageIndex, kind: 'area', points: previewPts, colorHex: activeColor, label: '' },
          calibration,
          pageWidthPt,
          pageHeightPt
        );
        return `${m.primaryFormatted} • ${m.secondaryFormatted || ''}`;
      }
      const a = toSvg(draftPoints[0]);
      const b = toSvg(cursorPt);
      return formatLength(Math.hypot(b.x - a.x, b.y - a.y) * calibration.unitsPerPoint, calibration.unit);
    }
    if (activeTool === 'angle' && previewPts.length === 3) {
      const m = computeMeasurementMetrics(
        { id: 'draft', pageIndex, kind: 'angle', points: previewPts, colorHex: activeColor, label: '' },
        calibration,
        pageWidthPt,
        pageHeightPt
      );
      return `∠ ${m.primaryFormatted}`;
    }
    return '';
  }, [cursorPt, draftPoints, activeTool, calibration, pageWidthPt, pageHeightPt, activeColor, pageIndex, t, fmt]);

  const strokeScale = Math.max(0.7, Math.min(2.2, pageWidthPt / 600));

  return (
    <div className="measure-surface-wrap">
      <svg
        ref={svgRef}
        className="measure-svg-layer"
        viewBox={`0 0 ${pageWidthPt} ${pageHeightPt}`}
        preserveAspectRatio="none"
        onMouseMove={(e) => setCursorPt(getPointerPoint(e))}
        onMouseLeave={() => setCursorPt(null)}
        onClick={handleSurfaceClick}
        onDoubleClick={handleSurfaceDoubleClick}
      >
        {/* Existing Calibration Reference Line (subtle guide if custom calibrated) */}
        {calibration.isCustomCalibrated && calibration.refLine && (
          <g className="measure-ref-line" opacity={0.55}>
            <line
              x1={toSvg(calibration.refLine[0]).x}
              y1={toSvg(calibration.refLine[0]).y}
              x2={toSvg(calibration.refLine[1]).x}
              y2={toSvg(calibration.refLine[1]).y}
              stroke="#2dd4bf"
              strokeWidth={1.4 * strokeScale}
              strokeDasharray={`${4 * strokeScale} ${3 * strokeScale}`}
            />
          </g>
        )}

        {/* Render Completed Measurements on Active Page */}
        {pageItems.map((item) => {
          const isSel = item.id === selectedMeasurementId;
          const metrics = computeMeasurementMetrics(item, calibration, pageWidthPt, pageHeightPt);
          const pts = item.points.map(toSvg);

          if (item.kind === 'distance' && pts.length >= 2) {
            const [a, b] = pts;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.max(1, Math.hypot(dx, dy));
            const nx = (-dy / d) * 7 * strokeScale;
            const ny = (dx / d) * 7 * strokeScale;
            return (
              <g
                key={item.id}
                className="measure-svg-item"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMeasurementId(item.id);
                }}
              >
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={item.colorHex}
                  strokeWidth={(isSel ? 2.8 : 1.9) * strokeScale}
                />
                <line
                  x1={a.x - nx}
                  y1={a.y - ny}
                  x2={a.x + nx}
                  y2={a.y + ny}
                  stroke={item.colorHex}
                  strokeWidth={1.6 * strokeScale}
                />
                <line
                  x1={b.x - nx}
                  y1={b.y - ny}
                  x2={b.x + nx}
                  y2={b.y + ny}
                  stroke={item.colorHex}
                  strokeWidth={1.6 * strokeScale}
                />
                <circle cx={a.x} cy={a.y} r={3 * strokeScale} fill={item.colorHex} />
                <circle cx={b.x} cy={b.y} r={3 * strokeScale} fill={item.colorHex} />
              </g>
            );
          }

          if (item.kind === 'perimeter' && pts.length >= 2) {
            const pointsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ');
            return (
              <g
                key={item.id}
                className="measure-svg-item"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMeasurementId(item.id);
                }}
              >
                <polyline
                  points={pointsAttr}
                  fill="none"
                  stroke={item.colorHex}
                  strokeWidth={(isSel ? 3 : 2) * strokeScale}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {pts.map((p, idx) => (
                  <circle
                    key={idx}
                    cx={p.x}
                    cy={p.y}
                    r={3.2 * strokeScale}
                    fill="#ffffff"
                    stroke={item.colorHex}
                    strokeWidth={1.5 * strokeScale}
                  />
                ))}
              </g>
            );
          }

          if (item.kind === 'area' && pts.length >= 3) {
            const pointsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ');
            return (
              <g
                key={item.id}
                className="measure-svg-item"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMeasurementId(item.id);
                }}
              >
                <polygon
                  points={pointsAttr}
                  fill={item.colorHex}
                  fillOpacity={isSel ? 0.3 : 0.19}
                  stroke={item.colorHex}
                  strokeWidth={(isSel ? 2.6 : 1.7) * strokeScale}
                />
                {pts.map((p, idx) => (
                  <circle
                    key={idx}
                    cx={p.x}
                    cy={p.y}
                    r={2.8 * strokeScale}
                    fill="#ffffff"
                    stroke={item.colorHex}
                    strokeWidth={1.3 * strokeScale}
                  />
                ))}
              </g>
            );
          }

          if (item.kind === 'angle' && pts.length >= 3) {
            const [a, v, b] = pts;
            const rArc = Math.min(
              26 * strokeScale,
              Math.hypot(a.x - v.x, a.y - v.y) * 0.45,
              Math.hypot(b.x - v.x, b.y - v.y) * 0.45
            );
            const ang1 = Math.atan2(a.y - v.y, a.x - v.x);
            const ang2 = Math.atan2(b.y - v.y, b.x - v.x);
            let diff = ang2 - ang1;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const sweep = diff >= 0 ? 1 : 0;
            const sx = v.x + Math.cos(ang1) * rArc;
            const sy = v.y + Math.sin(ang1) * rArc;
            const ex = v.x + Math.cos(ang2) * rArc;
            const ey = v.y + Math.sin(ang2) * rArc;
            return (
              <g
                key={item.id}
                className="measure-svg-item"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMeasurementId(item.id);
                }}
              >
                <line
                  x1={v.x}
                  y1={v.y}
                  x2={a.x}
                  y2={a.y}
                  stroke={item.colorHex}
                  strokeWidth={(isSel ? 2.8 : 1.8) * strokeScale}
                />
                <line
                  x1={v.x}
                  y1={v.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={item.colorHex}
                  strokeWidth={(isSel ? 2.8 : 1.8) * strokeScale}
                />
                {rArc > 4 && (
                  <path
                    d={`M ${sx} ${sy} A ${rArc} ${rArc} 0 0 ${sweep} ${ex} ${ey}`}
                    fill="none"
                    stroke={item.colorHex}
                    strokeWidth={1.6 * strokeScale}
                    strokeDasharray={`${3 * strokeScale} ${2 * strokeScale}`}
                  />
                )}
                <circle cx={v.x} cy={v.y} r={3.4 * strokeScale} fill={item.colorHex} />
              </g>
            );
          }

          void metrics;
          return null;
        })}

        {/* Active Draft Rubber-Band Geometry */}
        {draftPoints.length > 0 && cursorPt && (
          <g pointerEvents="none">
            {activeTool === 'area' && draftPoints.length >= 2 && (
              <polygon
                points={[...draftPoints, cursorPt]
                  .map((p) => {
                    const s = toSvg(p);
                    return `${s.x},${s.y}`;
                  })
                  .join(' ')}
                fill={activeColor}
                fillOpacity={0.14}
                stroke={activeColor}
                strokeWidth={1.6 * strokeScale}
                strokeDasharray={`${5 * strokeScale} ${3 * strokeScale}`}
              />
            )}
            {(activeTool === 'distance' ||
              activeTool === 'perimeter' ||
              activeTool === 'angle' ||
              activeTool === 'calibrate') && (
              <polyline
                points={[...draftPoints, cursorPt]
                  .map((p) => {
                    const s = toSvg(p);
                    return `${s.x},${s.y}`;
                  })
                  .join(' ')}
                fill="none"
                stroke={activeTool === 'calibrate' ? '#2dd4bf' : activeColor}
                strokeWidth={2 * strokeScale}
                strokeDasharray={`${5 * strokeScale} ${3 * strokeScale}`}
              />
            )}
            {draftPoints.map((p, idx) => {
              const s = toSvg(p);
              return (
                <circle
                  key={idx}
                  cx={s.x}
                  cy={s.y}
                  r={(idx === 0 && activeTool === 'area' ? 5.5 : 3.5) * strokeScale}
                  fill={idx === 0 && activeTool === 'area' ? '#10b981' : '#ffffff'}
                  stroke={activeTool === 'calibrate' ? '#2dd4bf' : activeColor}
                  strokeWidth={1.6 * strokeScale}
                />
              );
            })}
          </g>
        )}

        {/* Pending 2-Point Calibration Highlight Line */}
        {pendingCalLine && (
          <g pointerEvents="none">
            <line
              x1={toSvg(pendingCalLine[0]).x}
              y1={toSvg(pendingCalLine[0]).y}
              x2={toSvg(pendingCalLine[1]).x}
              y2={toSvg(pendingCalLine[1]).y}
              stroke="#2dd4bf"
              strokeWidth={2.6 * strokeScale}
            />
            <circle
              cx={toSvg(pendingCalLine[0]).x}
              cy={toSvg(pendingCalLine[0]).y}
              r={4.2 * strokeScale}
              fill="#2dd4bf"
            />
            <circle
              cx={toSvg(pendingCalLine[1]).x}
              cy={toSvg(pendingCalLine[1]).y}
              r={4.2 * strokeScale}
              fill="#2dd4bf"
            />
          </g>
        )}
      </svg>

      {/* Crisp HTML Floating Value Badges & Numbered Count Pins */}
      {pageItems.map((item) => {
        const isSel = item.id === selectedMeasurementId;
        const metrics = computeMeasurementMetrics(item, calibration, pageWidthPt, pageHeightPt);

        if (item.kind === 'count') {
          const pinNo = getCountPinNumber(allMeasurements, item.id);
          const catLabel = item.categoryId
            ? getCountCategoryLabel(item.categoryId, item.categoryName || t.measureToolCount, t)
            : item.categoryName || t.measureToolCount;
          return (
            <button
              key={item.id}
              type="button"
              className={`measure-count-pin ${isSel ? 'selected' : ''}`}
              style={{
                left: `${item.points[0].xPercent}%`,
                top: `${item.points[0].yPercent}%`,
                background: item.colorHex,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectMeasurementId(item.id);
              }}
              title={fmt(t.measurePinTitle, { category: catLabel, num: pinNo })}
            >
              {pinNo}
            </button>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            className={`measure-value-pill ${isSel ? 'selected' : ''}`}
            style={{
              left: `${metrics.centroidPercent.xPercent}%`,
              top: `${metrics.centroidPercent.yPercent}%`,
              borderColor: item.colorHex,
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectMeasurementId(item.id);
            }}
          >
            <span className="mv-dot" style={{ background: item.colorHex }} />
            <strong>{metrics.primaryFormatted}</strong>
            {metrics.secondaryFormatted && (
              <span className="mv-sub">{metrics.secondaryFormatted}</span>
            )}
          </button>
        );
      })}

      {/* Live Floating Cursor Readout HUD */}
      {cursorPt && livePreviewReadout && !pendingCalLine && (
        <div
          className="measure-live-hud"
          style={{
            left: `${Math.min(82, cursorPt.xPercent + 2)}%`,
            top: `${Math.max(4, cursorPt.yPercent - 5)}%`,
          }}
        >
          {shiftDown && <span className="ortho-badge">{t.measureOrthoBadge}</span>}
          <span>{livePreviewReadout}</span>
        </div>
      )}

      {/* Floating Finish Button for Multi-Point Polygon / Perimeter on Touch & Desktop */}
      {(activeTool === 'area' || activeTool === 'perimeter') &&
        draftPoints.length >= (activeTool === 'area' ? 3 : 2) && (
          <div className="measure-finish-float">
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={(e) => {
                e.stopPropagation();
                commitMultiPoint(draftPoints, activeTool);
              }}
            >
              <Check size={13} />{' '}
              {activeTool === 'area' ? t.measureFinishArea : t.measureFinishPath}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={(e) => {
                e.stopPropagation();
                setDraftPoints([]);
              }}
            >
              {t.measureCancel}
            </button>
          </div>
        )}

      {/* 2-Point Calibration Input Popover */}
      {pendingCalLine && (
        <div
          className="measure-cal-popover"
          style={{
            left: `${Math.max(15, Math.min(85, (pendingCalLine[0].xPercent + pendingCalLine[1].xPercent) / 2))}%`,
            top: `${Math.max(14, Math.min(80, (pendingCalLine[0].yPercent + pendingCalLine[1].yPercent) / 2))}%`,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="measure-cal-head">
            <strong>{t.measureCalPopoverTitle}</strong>
            <button
              type="button"
              className="sketch-icon-btn"
              onClick={() => setPendingCalLine(null)}
              title={t.measureClose}
              aria-label={t.measureClose}
            >
              <X size={13} />
            </button>
          </div>
          <div className="measure-cal-row">
            <input
              type="number"
              step="any"
              min="0.001"
              autoFocus
              value={calInputValue}
              onChange={(e) => setCalInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const val = parseFloat(calInputValue);
                  if (val > 0) {
                    const cal = createCalibrationFromTwoPoints(
                      pendingCalLine[0],
                      pendingCalLine[1],
                      val,
                      calInputUnit,
                      pageWidthPt,
                      pageHeightPt
                    );
                    onFinishTwoPointCalibration(cal, false);
                    setPendingCalLine(null);
                  }
                }
              }}
              className="mini-text-input"
              style={{ width: 92 }}
            />
            <select
              className="measure-unit-select"
              value={calInputUnit}
              onChange={(e) => setCalInputUnit(e.target.value as MeasurementUnit)}
            >
              {MEASUREMENT_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div className="measure-cal-actions">
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => {
                const val = parseFloat(calInputValue);
                if (val > 0) {
                  const cal = createCalibrationFromTwoPoints(
                    pendingCalLine[0],
                    pendingCalLine[1],
                    val,
                    calInputUnit,
                    pageWidthPt,
                    pageHeightPt
                  );
                  onFinishTwoPointCalibration(cal, false);
                  setPendingCalLine(null);
                }
              }}
            >
              {t.measureCalApplyPage}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={() => {
                const val = parseFloat(calInputValue);
                if (val > 0) {
                  const cal = createCalibrationFromTwoPoints(
                    pendingCalLine[0],
                    pendingCalLine[1],
                    val,
                    calInputUnit,
                    pageWidthPt,
                    pageHeightPt
                  );
                  onFinishTwoPointCalibration(cal, true);
                  setPendingCalLine(null);
                }
              }}
            >
              {t.measureCalAllPages}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. MeasurementTakeoffDrawer — Live Quantity Takeoff & Count Tally Panel
 * ========================================================================== */
interface MeasurementTakeoffDrawerProps {
  fileName: string;
  items: BlueprintMeasurementItem[];
  calibrationsByPage: Record<number, PageScaleCalibration>;
  pagesMeta: PageMeta[];
  selectedMeasurementId: string | null;
  onSelectMeasurement: (id: string, pageIndex: number) => void;
  onUpdateMeasurement: (id: string, patch: Partial<BlueprintMeasurementItem>) => void;
  onDeleteMeasurement: (id: string) => void;
  onSelectCountCategory: (categoryId: string) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const MeasurementTakeoffDrawer: React.FC<MeasurementTakeoffDrawerProps> = ({
  fileName,
  items,
  calibrationsByPage,
  pagesMeta,
  selectedMeasurementId,
  onSelectMeasurement,
  onUpdateMeasurement,
  onDeleteMeasurement,
  onSelectCountCategory,
  onClose,
  onToast,
}) => {
  const { t, fmt } = useUiPreferences();
  const summary = useMemo(
    () => buildTakeoffSummary(items, calibrationsByPage, pagesMeta),
    [items, calibrationsByPage, pagesMeta]
  );

  const baseSlug = fileName.replace(/\.pdf$/i, '') || 'Blueprint';

  const handleDownloadCsv = () => {
    const bytes = exportTakeoffToCsvBytes(items, calibrationsByPage, pagesMeta);
    triggerDownload(bytes, `${baseSlug}-takeoff.csv`, 'text/csv;charset=utf-8');
    onToast(fmt(t.measureToastExportCsv, { file: `${baseSlug}-takeoff.csv` }));
  };

  const handleDownloadXlsx = async () => {
    const bytes = await exportTakeoffToXlsxBytes(items, calibrationsByPage, pagesMeta);
    triggerDownload(
      bytes,
      `${baseSlug}-takeoff.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    onToast(fmt(t.measureToastExportXlsx, { file: `${baseSlug}-takeoff.xlsx` }));
  };

  return (
    <aside className="takeoff-drawer">
      <div className="outlines-head">
        <strong>{fmt(t.measureTakeoffHeading, { count: items.length })}</strong>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onClose}
          title={t.measureClose}
          aria-label={t.measureClose}
        >
          <X size={14} />
        </button>
      </div>

      {/* Totals Overview Cards */}
      <div className="takeoff-summary-cards">
        {summary.countGroups.length > 0 && (
          <div className="takeoff-group-box">
            <span className="takeoff-sec-title">
              {fmt(t.measureCountTalliesHeading, { count: summary.totalCountPins })}
            </span>
            <div className="takeoff-chip-grid">
              {summary.countGroups.map((g) => (
                <button
                  key={g.categoryId}
                  type="button"
                  className="takeoff-count-chip"
                  onClick={() => onSelectCountCategory(g.categoryId)}
                  title={t.measureActivateCatTitle}
                >
                  <span className="mv-dot" style={{ background: g.colorHex }} />
                  <span>{getCountCategoryLabel(g.categoryId, g.name, t)}</span>
                  <strong>{g.total}</strong>
                </button>
              ))}
            </div>
          </div>
        )}

        {(Object.keys(summary.totalAreaByUnit).length > 0 ||
          Object.keys(summary.totalLengthByUnit).length > 0) && (
          <div className="takeoff-group-box">
            <span className="takeoff-sec-title">{t.measureGeometryTotalsHeading}</span>
            <div className="takeoff-totals-list">
              {Object.entries(summary.totalAreaByUnit).map(([u, total]) => (
                <div key={`a-${u}`} className="takeoff-total-row">
                  <span>{t.measureTotalAreaLabel}</span>
                  <strong>
                    {formatArea(
                      total,
                      u.includes('ft')
                        ? 'ft'
                        : u.includes('in')
                        ? 'in'
                        : u.includes('mm')
                        ? 'mm'
                        : u.includes('cm')
                        ? 'cm'
                        : 'm'
                    )}
                  </strong>
                </div>
              ))}
              {Object.entries(summary.totalLengthByUnit).map(([u, total]) => (
                <div key={`l-${u}`} className="takeoff-total-row">
                  <span>{t.measureTotalLinearLabel}</span>
                  <strong>{formatLength(total, u as MeasurementUnit)}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Itemized Editable Rows */}
      <div className="takeoff-items-list">
        {items.length === 0 ? (
          <div className="takeoff-empty">{t.measureTakeoffEmpty}</div>
        ) : (
          items.map((item) => {
            const meta = pagesMeta[item.pageIndex] || { width: 595.28, height: 841.89 };
            const cal = calibrationsByPage[item.pageIndex] || DEFAULT_PAGE_CALIBRATION;
            const metrics = computeMeasurementMetrics(item, cal, meta.width, meta.height);
            const pinNo = item.kind === 'count' ? getCountPinNumber(items, item.id) : null;
            const isSel = item.id === selectedMeasurementId;
            const catDisplay = item.categoryId
              ? getCountCategoryLabel(item.categoryId, item.categoryName || t.measureToolCount, t)
              : item.categoryName || t.measureToolCount;

            return (
              <div
                key={item.id}
                className={`takeoff-item-row ${isSel ? 'selected' : ''}`}
                onClick={() => onSelectMeasurement(item.id, item.pageIndex)}
              >
                <span className="mv-dot" style={{ background: item.colorHex }} />
                <div className="takeoff-item-main">
                  <input
                    type="text"
                    className="takeoff-label-input"
                    value={item.label}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateMeasurement(item.id, { label: e.target.value })}
                  />
                  <span className="takeoff-item-meta">
                    {fmt(t.measurePageShort, { page: item.pageIndex + 1 })} •{' '}
                    {item.kind === 'count'
                      ? `${catDisplay} #${pinNo}`
                      : `${metrics.primaryFormatted}${
                          metrics.secondaryFormatted ? ` (${metrics.secondaryFormatted})` : ''
                        }`}
                  </span>
                </div>
                <button
                  type="button"
                  className="sketch-icon-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteMeasurement(item.id);
                  }}
                  title={t.measureDeleteItemTitle}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="takeoff-drawer-footer">
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          disabled={items.length === 0}
          onClick={handleDownloadCsv}
        >
          <Download size={12} /> {t.measureTakeoffExportCsv}
        </button>
        <button
          type="button"
          className="btn btn-primary btn-xs"
          disabled={items.length === 0}
          onClick={handleDownloadXlsx}
        >
          <FileSpreadsheet size={12} /> {t.measureTakeoffExportXlsx}
        </button>
      </div>
    </aside>
  );
};
