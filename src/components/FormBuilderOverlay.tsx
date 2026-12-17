import React, { useEffect, useRef, useState } from 'react';
import {
  AlignJustify,
  Calendar,
  Check,
  CheckSquare,
  Circle,
  Download,
  FileJson,
  FileSpreadsheet,
  FileType,
  GripHorizontal,
  ListFilter,
  Lock,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  DateStampFormat,
  FillSignStampKind,
  FontVaultPreferences,
  FormAutofillProfile,
  FormFieldKind,
  PdfFormFieldItem,
  VaultFontEntry,
} from '../types/pdf';
import {
  ensureVaultFontBytes,
  resolveLiveCssFontFamily,
} from '../services/fontVaultEngine';
import {
  autofillFormFieldsFromProfile,
  batchFillPdfFromCsvRows,
  deriveInitials,
  exportFormFieldsToJson,
  formatTodayForStamp,
  generateFormCsvTemplate,
  importFormFieldsFromJson,
  parseFormBatchCsv,
  saveAutofillProfile,
} from '../services/formEngine';
import { useUiPreferences } from '../i18n/I18nContext';
import type { UiDictionary } from '../i18n/translations';

const STAMP_INK_COLORS = [
  { hex: '#0f172a', labelKey: 'formInkBlack' },
  { hex: '#1d4ed8', labelKey: 'formInkBlue' },
  { hex: '#047857', labelKey: 'formInkGreen' },
  { hex: '#b91c1c', labelKey: 'formInkRed' },
] as const;

function getStampLabel(kind: FillSignStampKind, t: UiDictionary): string {
  switch (kind) {
    case 'check':
      return t.formStampCheck;
    case 'cross':
      return t.formStampCross;
    case 'dot':
      return t.formStampDot;
    case 'date':
      return t.formStampDate;
    case 'initials':
      return t.formStampInitials;
    case 'text-callout':
      return t.formStampFreeText;
  }
}

function triggerLocalDownload(bytes: Uint8Array | string, fileName: string, mime: string) {
  const blob =
    typeof bytes === 'string'
      ? new Blob([bytes], { type: mime })
      : new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export type FormInspectorTab = 'none' | 'field' | 'profile' | 'batch';

interface FormSharedProps {
  pageIndex: number;
  fields: PdfFormFieldItem[];
  selectedFieldId: string | null;
  onSelectFieldId: (id: string | null) => void;
  onChangeFields: (next: PdfFormFieldItem[]) => void;
  activeStampTool: FillSignStampKind | null;
  onChangeActiveStampTool: (tool: FillSignStampKind | null) => void;
  activeStampColor: string;
  onChangeActiveStampColor: (hex: string) => void;
  autofillProfile: FormAutofillProfile;
  onChangeAutofillProfile: (next: FormAutofillProfile) => void;
  vaultFonts?: VaultFontEntry[];
  fontPrefs?: FontVaultPreferences;
  onChangeFormFontId?: (fontId: string | null) => void;
  onOpenFontVault?: () => void;
}

interface FormRibbonProps extends FormSharedProps {
  inspectorTab: FormInspectorTab;
  onChangeInspectorTab: (tab: FormInspectorTab) => void;
  onSaveFillable: () => void;
  onFlattenForms: () => void;
  onToast: (msg: string) => void;
}

interface FormInspectorPanelProps extends FormSharedProps {
  activeTab: Exclude<FormInspectorTab, 'none'>;
  onChangeTab: (tab: Exclude<FormInspectorTab, 'none'>) => void;
  onClose: () => void;
  pdfBytes: Uint8Array | null;
  fileName: string;
  onToast: (msg: string) => void;
}

interface FormSurfaceProps extends FormSharedProps {
  zoom: number;
}

export const FormRibbon: React.FC<FormRibbonProps> = ({
  pageIndex,
  fields,
  selectedFieldId,
  onSelectFieldId,
  onChangeFields,
  activeStampTool,
  onChangeActiveStampTool,
  activeStampColor,
  onChangeActiveStampColor,
  autofillProfile,
  inspectorTab,
  onChangeInspectorTab,
  onSaveFillable,
  onFlattenForms,
  onToast,
}) => {
  const { t, fmt } = useUiPreferences();

  const activeFields = fields.filter((f) => !f.isDeleted);
  const selectedField = activeFields.find((f) => f.id === selectedFieldId) || null;

  const addField = (kind: Exclude<FormFieldKind, 'stamp'>, multiline = false) => {
    onChangeActiveStampTool(null);
    const id = crypto.randomUUID();
    const count = activeFields.length + 1;
    const newField: PdfFormFieldItem = {
      id,
      name: `${kind}_field_${count}`,
      pageIndex,
      kind,
      isNewField: true,
      xPercent: 18,
      yPercent: 25 + ((count * 5) % 45),
      widthPercent: kind === 'checkbox' ? 4 : 34,
      heightPercent: kind === 'checkbox' ? 2.8 : multiline ? 9 : 3.8,
      textValue: kind === 'dropdown' ? t.formDefaultOptApproved : '',
      checked: kind === 'checkbox',
      options:
        kind === 'dropdown'
          ? [t.formDefaultOptApproved, t.formDefaultOptPending, t.formDefaultOptRejected]
          : [],
      multiline,
      readOnly: false,
    };
    onChangeFields([...fields, newField]);
    onSelectFieldId(id);
  };

  const toggleStampTool = (preset: FillSignStampKind) => {
    onChangeActiveStampTool(activeStampTool === preset ? null : preset);
  };

  const updateSelected = (patch: Partial<PdfFormFieldItem>) => {
    if (!selectedField) return;
    onChangeFields(
      fields.map((f) => (f.id === selectedField.id ? { ...f, ...patch } : f))
    );
  };

  const handleQuickAutoFill = () => {
    const hasAnyValue = Boolean(
      autofillProfile.fullName.trim() ||
        autofillProfile.firstName.trim() ||
        autofillProfile.email.trim() ||
        autofillProfile.phone.trim() ||
        autofillProfile.company.trim() ||
        autofillProfile.address.trim()
    );
    if (!hasAnyValue) {
      onChangeInspectorTab('profile');
      onToast(t.formToastSetupProfile);
      return;
    }
    const { nextFields, filledCount } = autofillFormFieldsFromProfile(fields, autofillProfile);
    if (filledCount === 0) {
      onToast(t.formToastNoMatch);
      return;
    }
    onChangeFields(nextFields);
    onToast(
      fmt(filledCount === 1 ? t.formToastAutoFilledOne : t.formToastAutoFilledMany, {
        count: filledCount,
      })
    );
  };

  return (
    <div className="direct-edit-ribbon calm-slim-ribbon">
      <div className="edit-ribbon-tools">
        {/* Quick "Fill & Sign" Stamps */}
        <div className="fill-sign-stamp-group" role="group" aria-label={t.formStampGroupAria}>
          <button
            type="button"
            className={`btn btn-xs ${activeStampTool === 'check' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => toggleStampTool('check')}
            title={t.formStampCheckTitle}
          >
            <Check size={13} />
          </button>
          <button
            type="button"
            className={`btn btn-xs ${activeStampTool === 'cross' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => toggleStampTool('cross')}
            title={t.formStampCrossTitle}
          >
            <X size={13} />
          </button>
          <button
            type="button"
            className={`btn btn-xs ${activeStampTool === 'dot' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => toggleStampTool('dot')}
            title={t.formStampDotTitle}
          >
            <Circle size={11} fill="currentColor" />
          </button>
          <button
            type="button"
            className={`btn btn-xs ${activeStampTool === 'date' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => toggleStampTool('date')}
            title={`${t.formsDate} (${formatTodayForStamp(autofillProfile.dateFormat)})`}
          >
            <Calendar size={12} />
            <span>{t.formsDate}</span>
          </button>
          <button
            type="button"
            className={`btn btn-xs ${activeStampTool === 'initials' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => toggleStampTool('initials')}
            title={fmt(t.formStampInitialsTitle, { initials: deriveInitials(autofillProfile) })}
          >
            <strong>{deriveInitials(autofillProfile)}</strong>
          </button>
          <button
            type="button"
            className={`btn btn-xs ${activeStampTool === 'text-callout' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => toggleStampTool('text-callout')}
            title={t.formsFreeText}
          >
            <Type size={12} />
            <span>{t.formsFreeText}</span>
          </button>
          <div className="stamp-ink-dots" title={t.formInkColorTitle}>
            {STAMP_INK_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                className={`stamp-ink-dot ${activeStampColor === c.hex ? 'active' : ''}`}
                style={{ background: c.hex }}
                title={t[c.labelKey]}
                onClick={() => {
                  onChangeActiveStampColor(c.hex);
                  if (selectedField?.kind === 'stamp') {
                    updateSelected({ stampColor: c.hex });
                  }
                }}
              />
            ))}
          </div>
        </div>

        <div className="toolbar-divider" />

        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => addField('text', false)}
          title={t.formsAddField}
        >
          <Type size={13} />
          <span>{t.formsAddField}</span>
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => addField('checkbox')}
          title={t.formsAddCheck}
        >
          <CheckSquare size={13} />
          <span className="hide-lg">{t.formsAddCheck}</span>
        </button>

        <div className="toolbar-divider" />

        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={handleQuickAutoFill}
          title={t.formsAutoFill}
        >
          <Sparkles size={13} />
          <span>{t.formsAutoFill}</span>
        </button>

        <button
          type="button"
          className={`btn btn-ghost btn-xs hide-md ${inspectorTab === 'batch' ? 'active-toggle' : ''}`}
          onClick={() => onChangeInspectorTab(inspectorTab === 'batch' ? 'none' : 'batch')}
          title={t.formsJsonCsvBatch}
        >
          <FileSpreadsheet size={13} />
          <span>{t.inspectorBatchTab}</span>
        </button>
      </div>

      <div className="edit-ribbon-commit">
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          disabled={activeFields.length === 0}
          onClick={onFlattenForms}
          title={t.formsFlatten}
        >
          <Lock size={13} />
          <span>{t.formsFlatten}</span>
        </button>
        <button
          type="button"
          className="btn btn-primary btn-xs"
          disabled={activeFields.length === 0}
          onClick={onSaveFillable}
          title={t.formsSaveForm}
        >
          <Check size={13} />
          <span>{t.formsSaveForm}</span>
        </button>
        <button
          type="button"
          className={`btn btn-ghost btn-xs ${inspectorTab !== 'none' ? 'active-toggle' : ''}`}
          onClick={() => onChangeInspectorTab(inspectorTab === 'none' ? 'field' : 'none')}
          title={t.viewerInspector}
        >
          <SlidersHorizontal size={13} />
          <span className="hide-sm">{t.viewerInspector}</span>
        </button>
      </div>
    </div>
  );
};

export const FormInspectorPanel: React.FC<FormInspectorPanelProps> = ({
  pageIndex,
  fields,
  selectedFieldId,
  onSelectFieldId,
  onChangeFields,
  onChangeActiveStampTool,
  autofillProfile,
  onChangeAutofillProfile,
  vaultFonts = [],
  fontPrefs,
  onChangeFormFontId,
  onOpenFontVault,
  activeTab,
  onChangeTab,
  onClose,
  pdfBytes,
  fileName,
  onToast,
}) => {
  const { t, fmt } = useUiPreferences();
  const [profileDraft, setProfileDraft] = useState<FormAutofillProfile>(autofillProfile);
  const [csvParsed, setCsvParsed] = useState<{
    fileName: string;
    headers: string[];
    rows: Record<string, string>[];
  } | null>(null);
  const [filenameColumn, setFilenameColumn] = useState<string>('');
  const [batchFlatten, setBatchFlatten] = useState<boolean>(true);
  const [batchBusy, setBatchBusy] = useState<string>('');

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setProfileDraft(autofillProfile);
  }, [autofillProfile]);

  const activeFields = fields.filter((f) => !f.isDeleted);
  const selectedField = activeFields.find((f) => f.id === selectedFieldId) || null;
  const slug = fileName.replace(/\.pdf$/i, '') || 'Form';

  const addField = (kind: Exclude<FormFieldKind, 'stamp'>, multiline = false) => {
    onChangeActiveStampTool(null);
    const id = crypto.randomUUID();
    const count = activeFields.length + 1;
    const newField: PdfFormFieldItem = {
      id,
      name: `${kind}_field_${count}`,
      pageIndex,
      kind,
      isNewField: true,
      xPercent: 18,
      yPercent: 25 + ((count * 5) % 45),
      widthPercent: kind === 'checkbox' ? 4 : 34,
      heightPercent: kind === 'checkbox' ? 2.8 : multiline ? 9 : 3.8,
      textValue: kind === 'dropdown' ? t.formDefaultOptApproved : '',
      checked: kind === 'checkbox',
      options:
        kind === 'dropdown'
          ? [t.formDefaultOptApproved, t.formDefaultOptPending, t.formDefaultOptRejected]
          : [],
      multiline,
      readOnly: false,
    };
    onChangeFields([...fields, newField]);
    onSelectFieldId(id);
  };

  const updateSelected = (patch: Partial<PdfFormFieldItem>) => {
    if (!selectedField) return;
    onChangeFields(
      fields.map((f) => (f.id === selectedField.id ? { ...f, ...patch } : f))
    );
  };

  const deleteSelected = () => {
    if (!selectedField) return;
    if (selectedField.isNewField) {
      onChangeFields(fields.filter((f) => f.id !== selectedField.id));
    } else {
      onChangeFields(
        fields.map((f) => (f.id === selectedField.id ? { ...f, isDeleted: true } : f))
      );
    }
    onSelectFieldId(null);
  };

  const handleSaveProfile = (andFill: boolean) => {
    saveAutofillProfile(profileDraft);
    onChangeAutofillProfile(profileDraft);
    if (andFill) {
      const { nextFields, filledCount } = autofillFormFieldsFromProfile(fields, profileDraft);
      if (filledCount > 0) {
        onChangeFields(nextFields);
        onToast(
          fmt(filledCount === 1 ? t.formToastProfileFilledOne : t.formToastProfileFilledMany, {
            count: filledCount,
          })
        );
      } else {
        onToast(t.formToastProfileSavedNoMatch);
      }
    } else {
      onToast(t.formToastProfileSaved);
    }
  };

  const handleExportJson = () => {
    if (activeFields.length === 0) {
      onToast(t.formToastJsonEmpty);
      return;
    }
    const json = exportFormFieldsToJson(fields, fileName);
    triggerLocalDownload(json, `${slug}-form-data.json`, 'application/json;charset=utf-8');
    onToast(
      fmt(t.formToastJsonExported, {
        count: activeFields.length,
        file: `${slug}-form-data.json`,
      })
    );
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const { nextFields, matchedCount, totalKeys } = importFormFieldsFromJson(fields, text);
      if (matchedCount === 0) {
        onToast(fmt(t.formToastJsonNoMatch, { count: totalKeys }));
        return;
      }
      onChangeFields(nextFields);
      onToast(
        fmt(matchedCount === 1 ? t.formToastJsonRestoredOne : t.formToastJsonRestoredMany, {
          count: matchedCount,
          file: file.name,
        })
      );
    } catch {
      onToast(t.formToastJsonInvalid);
    }
  };

  const handleDownloadCsvTemplate = () => {
    if (activeFields.length === 0) {
      onToast(t.formToastCsvTemplateEmpty);
      return;
    }
    const csv = generateFormCsvTemplate(fields);
    triggerLocalDownload(csv, `${slug}-batch-template.csv`, 'text/csv;charset=utf-8');
    onToast(fmt(t.formToastCsvTemplateDownloaded, { file: `${slug}-batch-template.csv` }));
  };

  const handleUploadBatchCsv = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseFormBatchCsv(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        onToast(t.formToastCsvEmpty);
        return;
      }
      setCsvParsed({ fileName: file.name, headers: parsed.headers, rows: parsed.rows });
      setFilenameColumn(parsed.headers[0] || '');
      onToast(
        fmt(t.formToastCsvLoaded, {
          file: file.name,
          rows: parsed.rows.length,
          cols: parsed.headers.length,
        })
      );
    } catch {
      onToast(t.formToastCsvParseFailed);
    }
  };

  const handleRunBatchCsvFill = async () => {
    if (!pdfBytes || !csvParsed || csvParsed.rows.length === 0) return;
    setBatchBusy(fmt(t.formBatchGenerating, { done: 0, total: csvParsed.rows.length }));
    try {
      const result = await batchFillPdfFromCsvRows(pdfBytes, fields, csvParsed.rows, {
        baseFileName: fileName,
        filenameColumn: filenameColumn || undefined,
        flatten: batchFlatten,
        fontOptions: {
          vaultFonts,
          customFontId: fontPrefs?.defaultFormFontId ?? null,
          autoUnicodeFallback: fontPrefs?.autoUnicodeFallback ?? true,
        },
        onProgress: (done, total) => setBatchBusy(fmt(t.formBatchGenerating, { done, total })),
      });
      triggerLocalDownload(
        result.zipBytes,
        `${slug}-batch-${result.generatedCount}-filled.zip`,
        'application/zip'
      );
      onToast(
        fmt(t.formToastBatchDone, {
          count: result.generatedCount,
          file: `${slug}-batch-${result.generatedCount}-filled.zip`,
        })
      );
    } catch {
      onToast(t.formToastBatchFailed);
    } finally {
      setBatchBusy('');
    }
  };

  const matchedCsvColCount = csvParsed
    ? csvParsed.headers.filter((h) =>
        activeFields.some(
          (f) =>
            f.name.toLowerCase().replace(/[^a-z0-9]/g, '') ===
            h.toLowerCase().replace(/[^a-z0-9]/g, '')
        )
      ).length
    : 0;

  return (
    <aside className="calm-right-inspector calm-form-inspector" aria-label={t.viewerInspector}>
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) handleImportJsonFile(f);
        }}
      />
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,.tsv,text/csv,text/plain"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) handleUploadBatchCsv(f);
        }}
      />

      <div className="calm-inspector-head">
        <div className="calm-inspector-title">
          <SlidersHorizontal size={14} />
          <strong>{t.modeForms}</strong>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onClose}
          title={t.formCloseInspector}
          aria-label={t.formCloseInspector}
        >
          <X size={14} />
        </button>
      </div>

      <div className="calm-inspector-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'field'}
          className={`calm-inspector-tab ${activeTab === 'field' ? 'active' : ''}`}
          onClick={() => onChangeTab('field')}
        >
          {t.inspectorFieldTab}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'profile'}
          className={`calm-inspector-tab ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => onChangeTab('profile')}
        >
          <UserCheck size={12} />
          <span>{t.inspectorProfileTab}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'batch'}
          className={`calm-inspector-tab ${activeTab === 'batch' ? 'active' : ''}`}
          onClick={() => onChangeTab('batch')}
        >
          <FileSpreadsheet size={12} />
          <span>{t.inspectorBatchTab}</span>
        </button>
      </div>

      <div className="calm-inspector-body">
        {activeTab === 'field' && (
          <>
            <div className="calm-inspector-section">
              <div className="calm-inspector-sec-head">
                <span>{t.formAddAcroFieldsHeading}</span>
              </div>
              <div className="calm-inspector-row-2">
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => addField('text', false)}
                >
                  <Type size={13} /> {t.formsAddField}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => addField('text', true)}
                >
                  <AlignJustify size={13} /> {t.formsAddArea}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => addField('checkbox')}
                >
                  <CheckSquare size={13} /> {t.formsAddCheck}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => addField('dropdown')}
                >
                  <ListFilter size={13} /> {t.formsAddDrop}
                </button>
              </div>
            </div>

            {onChangeFormFontId && (
              <div className="calm-inspector-section">
                <div className="calm-inspector-sec-head">
                  <span>{t.fontVaultFormFontLabel}</span>
                  {onOpenFontVault && (
                    <button
                      type="button"
                      className="calm-inline-link"
                      onClick={onOpenFontVault}
                    >
                      <FileType size={12} /> {t.fontVaultBtn} ({vaultFonts.length})
                    </button>
                  )}
                </div>
                <select
                  className="calm-inspector-select"
                  value={fontPrefs?.defaultFormFontId || ''}
                  onChange={(e) => {
                    const nextId = e.target.value || null;
                    if (nextId) {
                      const chosen = vaultFonts.find((f) => f.id === nextId);
                      if (chosen) void ensureVaultFontBytes(chosen);
                    }
                    onChangeFormFontId(nextId);
                  }}
                  aria-label={t.fontVaultFormFontLabel}
                >
                  <option value="">{t.formDefaultFontHelvetica}</option>
                  {vaultFonts.map((vf) => (
                    <option key={vf.id} value={vf.id}>
                      {vf.displayName} ({vf.format.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="calm-inspector-section">
              <div className="calm-inspector-sec-head">
                <span>{t.formSelectedFieldHeading}</span>
                {selectedField && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon danger-text"
                    onClick={deleteSelected}
                    title={t.formDeleteFieldTitle}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>

              {selectedField ? (
                <div className="calm-inspector-stack">
                  <label className="calm-field-mini">
                    <span>{t.formFieldNameLabel}</span>
                    <input
                      type="text"
                      value={selectedField.name}
                      onChange={(e) => updateSelected({ name: e.target.value })}
                      className="calm-inspector-input"
                      disabled={!selectedField.isNewField}
                    />
                  </label>

                  {selectedField.kind === 'dropdown' && (
                    <label className="calm-field-mini">
                      <span>{t.formDropdownOptionsLabel}</span>
                      <input
                        type="text"
                        value={selectedField.options.join(', ')}
                        onChange={(e) => {
                          const opts = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          updateSelected({
                            options: opts,
                            textValue: opts[0] ?? '',
                          });
                        }}
                        className="calm-inspector-input"
                        placeholder={t.formDropdownOptionsPlaceholder}
                      />
                    </label>
                  )}
                </div>
              ) : (
                <p className="calm-inspector-hint">{t.formNoFieldSelectedHint}</p>
              )}
            </div>
          </>
        )}

        {activeTab === 'profile' && (
          <div className="calm-inspector-section">
            <div className="calm-inspector-profile-grid">
              <label className="calm-field-mini">
                <span>{t.formProfileFullName}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.fullName}
                  placeholder={t.formPhFullName}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, fullName: e.target.value }))
                  }
                />
              </label>
              <label className="calm-field-mini">
                <span>{t.formProfileInitials}</span>
                <input
                  type="text"
                  maxLength={4}
                  className="calm-inspector-input"
                  value={profileDraft.initials}
                  placeholder={t.formPhInitials}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, initials: e.target.value.toUpperCase() }))
                  }
                />
              </label>
              <label className="calm-field-mini">
                <span>{t.formProfileFirstName}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.firstName}
                  placeholder={t.formPhFirstName}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, firstName: e.target.value }))
                  }
                />
              </label>
              <label className="calm-field-mini">
                <span>{t.formProfileLastName}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.lastName}
                  placeholder={t.formPhLastName}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, lastName: e.target.value }))
                  }
                />
              </label>
              <label className="calm-field-mini full">
                <span>{t.formProfileEmail}</span>
                <input
                  type="email"
                  className="calm-inspector-input"
                  value={profileDraft.email}
                  placeholder={t.formPhEmail}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, email: e.target.value }))}
                />
              </label>
              <label className="calm-field-mini full">
                <span>{t.formProfilePhone}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.phone}
                  placeholder="+1 555 0199"
                  onChange={(e) => setProfileDraft((p) => ({ ...p, phone: e.target.value }))}
                />
              </label>
              <label className="calm-field-mini full">
                <span>{t.formProfileCompany}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.company}
                  placeholder={t.formPhCompany}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, company: e.target.value }))}
                />
              </label>
              <label className="calm-field-mini full">
                <span>{t.formProfileJobTitle}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.jobTitle}
                  placeholder={t.formPhJobTitle}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, jobTitle: e.target.value }))}
                />
              </label>
              <label className="calm-field-mini full">
                <span>{t.formProfileAddress}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.address}
                  placeholder={t.formPhAddress}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, address: e.target.value }))}
                />
              </label>
              <label className="calm-field-mini">
                <span>{t.formProfileCity}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.city}
                  placeholder={t.formPhCity}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, city: e.target.value }))}
                />
              </label>
              <label className="calm-field-mini">
                <span>{t.formProfilePostalCode}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.postalCode}
                  placeholder={t.formPhPostalCode}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, postalCode: e.target.value }))
                  }
                />
              </label>
              <label className="calm-field-mini">
                <span>{t.formProfileCountry}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.country}
                  placeholder={t.formPhCountry}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, country: e.target.value }))}
                />
              </label>
              <label className="calm-field-mini">
                <span>{t.formProfileTaxId}</span>
                <input
                  type="text"
                  className="calm-inspector-input"
                  value={profileDraft.taxId}
                  placeholder={t.formPhTaxId}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, taxId: e.target.value }))}
                />
              </label>
              <label className="calm-field-mini full">
                <span>{t.formDateFmtLabel}</span>
                <select
                  className="calm-inspector-select"
                  value={profileDraft.dateFormat}
                  onChange={(e) =>
                    setProfileDraft((p) => ({
                      ...p,
                      dateFormat: e.target.value as DateStampFormat,
                    }))
                  }
                >
                  <option value="iso">
                    {fmt(t.formDateFmtIso, { sample: formatTodayForStamp('iso') })}
                  </option>
                  <option value="us">
                    {fmt(t.formDateFmtUs, { sample: formatTodayForStamp('us') })}
                  </option>
                  <option value="eu">
                    {fmt(t.formDateFmtEu, { sample: formatTodayForStamp('eu') })}
                  </option>
                </select>
              </label>
            </div>
            <div className="calm-inspector-stack" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={() => handleSaveProfile(true)}
                style={{ width: '100%' }}
              >
                <Sparkles size={13} /> {t.formSaveAndFillBtn}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => handleSaveProfile(false)}
                style={{ width: '100%' }}
              >
                {t.formSaveProfileBtn}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'batch' && (
          <>
            <div className="calm-inspector-section">
              <div className="calm-inspector-sec-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <FileJson size={13} className="accent-icon" /> {t.formJsonSnapshotHeading}
                </span>
              </div>
              <p className="calm-inspector-hint">{t.formJsonSnapshotHint}</p>
              <div className="calm-inspector-stack">
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={activeFields.length === 0}
                  onClick={handleExportJson}
                  style={{ width: '100%' }}
                >
                  <Download size={13} /> {t.formExportJsonBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={activeFields.length === 0}
                  onClick={() => jsonInputRef.current?.click()}
                  style={{ width: '100%' }}
                >
                  <Upload size={13} /> {t.formImportJsonBtn}
                </button>
              </div>
            </div>

            <div className="calm-inspector-section">
              <div className="calm-inspector-sec-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <FileSpreadsheet size={13} className="emerald-icon" /> {t.formCsvMergeHeading}
                </span>
              </div>
              <p className="calm-inspector-hint">
                {fmt(t.formCsvMergeHint, {
                  freeText: t.formsFreeText,
                  addField: t.formsAddField,
                })}
              </p>
              <div className="calm-inspector-stack">
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={activeFields.length === 0}
                  onClick={handleDownloadCsvTemplate}
                  style={{ width: '100%' }}
                >
                  <Download size={13} /> {t.formDownloadCsvTemplateBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={activeFields.length === 0 || !pdfBytes}
                  onClick={() => csvInputRef.current?.click()}
                  style={{ width: '100%' }}
                >
                  <Upload size={13} /> {t.formUploadCsvBtn}
                </button>
              </div>

              {csvParsed && (
                <div className="calm-inspector-csv-box">
                  <div className="csv-ready-meta">
                    <strong>{csvParsed.fileName}</strong>
                    <span>
                      {fmt(
                        csvParsed.rows.length === 1
                          ? t.formCsvMetaOneRow
                          : t.formCsvMetaManyRows,
                        {
                          rows: csvParsed.rows.length,
                          matched: matchedCsvColCount,
                          total: csvParsed.headers.length,
                        }
                      )}
                    </span>
                  </div>
                  <label className="calm-field-mini">
                    <span>{t.formCsvFilenameColLabel}</span>
                    <select
                      className="calm-inspector-select"
                      value={filenameColumn}
                      onChange={(e) => setFilenameColumn(e.target.value)}
                    >
                      <option value="">{t.formCsvFilenameRowNum}</option>
                      {csvParsed.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="perm-check-item" style={{ fontSize: 11.5 }}>
                    <input
                      type="checkbox"
                      checked={batchFlatten}
                      onChange={(e) => setBatchFlatten(e.target.checked)}
                    />
                    <span>{t.formCsvFlattenPdfs}</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    disabled={Boolean(batchBusy) || !pdfBytes}
                    onClick={handleRunBatchCsvFill}
                    style={{ width: '100%' }}
                  >
                    <Download size={13} />
                    <span>
                      {batchBusy ||
                        fmt(t.formCsvGenerateBtn, { count: csvParsed.rows.length })}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};

export const FormSurface: React.FC<FormSurfaceProps> = ({
  pageIndex,
  zoom,
  fields,
  selectedFieldId,
  onSelectFieldId,
  onChangeFields,
  activeStampTool,
  onChangeActiveStampTool,
  activeStampColor,
  autofillProfile,
  vaultFonts = [],
  fontPrefs,
}) => {
  const { t, fmt } = useUiPreferences();
  const formCssFont = resolveLiveCssFontFamily(
    'sans',
    fontPrefs?.defaultFormFontId || undefined,
    vaultFonts
  );
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<{
    mode: 'move' | 'resize';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const pageFields = fields.filter((f) => f.pageIndex === pageIndex && !f.isDeleted);

  const updateField = (id: string, patch: Partial<PdfFormFieldItem>) => {
    onChangeFields(fields.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  useEffect(() => {
    if (!activeStampTool) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onChangeActiveStampTool(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeStampTool, onChangeActiveStampTool]);

  useEffect(() => {
    if (!dragState) return;

    const onMove = (e: PointerEvent) => {
      const surf = surfaceRef.current;
      if (!surf) return;
      const rect = surf.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dxPct = ((e.clientX - dragState.startX) / rect.width) * 100;
      const dyPct = ((e.clientY - dragState.startY) / rect.height) * 100;

      if (dragState.mode === 'move') {
        updateField(dragState.id, {
          xPercent: Math.max(0, Math.min(97, dragState.origX + dxPct)),
          yPercent: Math.max(0, Math.min(97, dragState.origY + dyPct)),
        });
      } else {
        updateField(dragState.id, {
          widthPercent: Math.max(1.8, Math.min(100 - dragState.origX, dragState.origW + dxPct)),
          heightPercent: Math.max(1.6, Math.min(100 - dragState.origY, dragState.origH + dyPct)),
        });
      }
    };

    const onUp = () => setDragState(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragState, fields]);

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (!activeStampTool) {
      onSelectFieldId(null);
      return;
    }

    const surf = surfaceRef.current;
    if (!surf) return;
    const rect = surf.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const clickY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;

    const isMark =
      activeStampTool === 'check' || activeStampTool === 'cross' || activeStampTool === 'dot';
    const wPct = isMark
      ? 2.8
      : activeStampTool === 'initials'
        ? 7.5
        : activeStampTool === 'date'
          ? 15
          : 26;
    const hPct = isMark ? 2.2 : 3.2;

    const id = crypto.randomUUID();
    const count = fields.filter((f) => !f.isDeleted).length + 1;
    const defaultText =
      activeStampTool === 'date'
        ? formatTodayForStamp(autofillProfile.dateFormat)
        : activeStampTool === 'initials'
          ? deriveInitials(autofillProfile)
          : activeStampTool === 'text-callout'
            ? ''
            : '';

    const created: PdfFormFieldItem = {
      id,
      name: `${activeStampTool}_${count}`,
      pageIndex,
      kind: 'stamp',
      isNewField: true,
      xPercent: Math.max(0.5, Math.min(98 - wPct, clickX - wPct / 2)),
      yPercent: Math.max(0.5, Math.min(98 - hPct, clickY - hPct / 2)),
      widthPercent: wPct,
      heightPercent: hPct,
      textValue: defaultText,
      checked: false,
      options: [],
      multiline: false,
      readOnly: false,
      stampPreset: activeStampTool,
      stampColor: activeStampColor,
    };

    onChangeFields([...fields, created]);
    onSelectFieldId(id);

    // Keep mark tools (✓ / ✕ / ●) active for rapid multi-box clicking; release text stamps immediately for typing
    if (!isMark) {
      onChangeActiveStampTool(null);
    }
  };

  return (
    <div
      ref={surfaceRef}
      className={`direct-edit-surface ${activeStampTool ? 'stamp-placing-cursor' : ''}`}
      onClick={handleSurfaceClick}
    >
      {activeStampTool && (
        <div className="fill-sign-place-banner" onClick={(e) => e.stopPropagation()}>
          {fmt(t.formPlaceBanner, {
            page: pageIndex + 1,
            stamp: getStampLabel(activeStampTool, t),
          })}
        </div>
      )}

      {pageFields.map((field) => {
        const isSelected = selectedFieldId === field.id;
        const isStamp = field.kind === 'stamp';
        const stampInk = field.stampColor || '#0f172a';

        return (
          <div
            key={field.id}
            className={`acroform-widget-box ${isStamp ? 'fill-sign-stamp-box' : ''} ${
              isSelected ? 'selected' : ''
            }`}
            style={{
              left: `${field.xPercent}%`,
              top: `${field.yPercent}%`,
              width: `${field.widthPercent}%`,
              height: `${field.heightPercent}%`,
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectFieldId(field.id);
            }}
          >
            {/* Drag Handle Tab */}
            <div
              className="form-drag-tab"
              title={fmt(t.formDragHandleTitle, { name: field.name })}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectFieldId(field.id);
                setDragState({
                  mode: 'move',
                  id: field.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: field.xPercent,
                  origY: field.yPercent,
                  origW: field.widthPercent,
                  origH: field.heightPercent,
                });
              }}
            >
              <GripHorizontal size={11} />
            </div>

            {isStamp && field.stampPreset === 'check' && (
              <svg viewBox="0 0 24 24" className="stamp-vector-mark" aria-label={t.formStampCheckAria}>
                <path
                  d="M3.5 12.5 L9.8 19.2 L20.8 4.2"
                  fill="none"
                  stroke={stampInk}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}

            {isStamp && field.stampPreset === 'cross' && (
              <svg viewBox="0 0 24 24" className="stamp-vector-mark" aria-label={t.formStampCrossAria}>
                <path
                  d="M4.5 4.5 L19.5 19.5 M19.5 4.5 L4.5 19.5"
                  fill="none"
                  stroke={stampInk}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </svg>
            )}

            {isStamp && field.stampPreset === 'dot' && (
              <svg viewBox="0 0 24 24" className="stamp-vector-mark" aria-label={t.formStampDotAria}>
                <circle cx="12" cy="12" r="8.2" fill={stampInk} />
              </svg>
            )}

            {isStamp &&
              (field.stampPreset === 'date' ||
                field.stampPreset === 'initials' ||
                field.stampPreset === 'text-callout' ||
                !field.stampPreset) && (
                <input
                  type="text"
                  autoFocus={isSelected && field.stampPreset === 'text-callout'}
                  value={field.textValue}
                  placeholder={
                    field.stampPreset === 'date'
                      ? t.formStampDatePlaceholder
                      : field.stampPreset === 'initials'
                        ? t.formStampInitialsPlaceholder
                        : t.formStampTextPlaceholder
                  }
                  onFocus={() => onSelectFieldId(field.id)}
                  onChange={(e) => updateField(field.id, { textValue: e.target.value })}
                  className="stamp-inline-input"
                  style={{
                    color: stampInk,
                    fontFamily: formCssFont,
                    fontWeight: field.stampPreset === 'initials' ? 800 : 600,
                    fontSize: `${Math.max(10, 12.5 * zoom)}px`,
                  }}
                />
              )}

            {field.kind === 'text' && !field.multiline && (
              <input
                type="text"
                value={field.textValue}
                disabled={field.readOnly}
                placeholder={field.name}
                onFocus={() => onSelectFieldId(field.id)}
                onChange={(e) => updateField(field.id, { textValue: e.target.value })}
                className="acroform-input"
                style={{ fontFamily: formCssFont, fontSize: `${Math.max(10, 11 * zoom)}px` }}
              />
            )}

            {field.kind === 'text' && field.multiline && (
              <textarea
                value={field.textValue}
                disabled={field.readOnly}
                placeholder={field.name}
                onFocus={() => onSelectFieldId(field.id)}
                onChange={(e) => updateField(field.id, { textValue: e.target.value })}
                className="acroform-textarea"
                style={{ fontFamily: formCssFont, fontSize: `${Math.max(10, 11 * zoom)}px` }}
              />
            )}

            {field.kind === 'checkbox' && (
              <button
                type="button"
                disabled={field.readOnly}
                className={`acroform-checkbox ${field.checked ? 'checked' : ''}`}
                onClick={() => updateField(field.id, { checked: !field.checked })}
              >
                {field.checked ? '✓' : ''}
              </button>
            )}

            {field.kind === 'dropdown' && (
              <select
                value={field.textValue}
                disabled={field.readOnly}
                onFocus={() => onSelectFieldId(field.id)}
                onChange={(e) => updateField(field.id, { textValue: e.target.value })}
                className="acroform-select"
                style={{ fontFamily: formCssFont, fontSize: `${Math.max(10, 11 * zoom)}px` }}
              >
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            )}

            {isSelected && (
              <div
                className="sig-resize-handle"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDragState({
                    mode: 'resize',
                    id: field.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: field.xPercent,
                    origY: field.yPercent,
                    origW: field.widthPercent,
                    origH: field.heightPercent,
                  });
                }}
                title={t.formResizeHandleTitle}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};
