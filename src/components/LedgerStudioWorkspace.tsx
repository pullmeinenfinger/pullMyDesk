import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useUiPreferences } from '../i18n/I18nContext';
import {
  Archive,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  Copy,
  Crosshair,
  Database,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderOpen,
  FolderPlus,
  HardDrive,
  KeyRound,
  Landmark,
  Lock,
  Paperclip,
  Plus,
  QrCode,
  RefreshCw,
  Scissors,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  COUNTRY_STARTER_LIST,
  createStarterWorkspaceForCountry,
  type LedgerColType,
  type LedgerColumnDef,
  type LedgerCountryCode,
  type LedgerDomainMode,
  type LedgerRow,
  type LedgerWorkspaceDoc,
  type LedgerWorkspaceSchema,
} from '../services/ledgerPresets';
import {
  analyzeBulkPdfPagesForEntities,
  buildLedgerFolderSyncFiles,
  deleteLedgerWorkspace,
  executeBulkPdfSplitToLedger,
  exportAccountantCsvBytes,
  exportEntitiesCsvBytes,
  exportLedgerCsvBytes,
  exportPortableWorkspaceZipBytes,
  generateBatchPdfsFromLedger,
  loadAllLedgerWorkspaces,
  loadLinkedPdfBlob,
  matchPdfBytesToNewLedgerRow,
  mergeDiskFolderFilesIntoWorkspace,
  parseCsvText,
  parseNumericCell,
  recomputeLedgerRow,
  saveLedgerWorkspace,
  saveLinkedPdfBlob,
  type BulkSplitPageMatch,
} from '../services/ledgerEngine';
import {
  getNativeDefaultLedgerDir,
  isTauriRuntime,
  isWebDirectorySyncSupported,
  pickWebSyncDirectory,
  readNativeLedgerFolder,
  readWebLedgerFolder,
  writeNativeLedgerFolder,
  writeWebLedgerFolder,
  type WebDirectoryHandleLike,
} from '../services/platformAdapter';
import {
  generateLocalSigningCertificate,
  loadLocalCertificates,
  loadLocalCertificatesAsync,
  saveLocalCertificatesAsync,
} from '../services/digitalSignatureEngine';
import type { LocalSigningCertificate } from '../types/pdf';
import { matchStandaloneXmlToNewLedgerRow } from '../services/ledgerIntelligenceEngine';
import { VisualPdfLedgerMatcher } from './VisualPdfLedgerMatcher';
import {
  LedgerBankReconcileTab,
  LedgerReportsAndStatementsTab,
} from './LedgerReportsAndReconcile';

interface LedgerStudioWorkspaceProps {
  activePdfBytes: Uint8Array | null;
  activePdfFileName: string;
  onOpenPdfInViewer: (bytes: Uint8Array, fileName: string) => void;
  onToast: (message: string) => void;
}

type LedgerSubTab = 'ledger' | 'entities' | 'reports' | 'reconcile' | 'automation' | 'schema';

function triggerBytesDownload(bytes: Uint8Array, fileName: string, mime: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function getCountryFlag(code: LedgerCountryCode): string {
  return COUNTRY_STARTER_LIST.find((c) => c.code === code)?.flag || '🌐';
}

export const LedgerStudioWorkspace: React.FC<LedgerStudioWorkspaceProps> = ({
  activePdfBytes,
  activePdfFileName,
  onOpenPdfInViewer,
  onToast,
}) => {
  const { t } = useUiPreferences();
  const [workspaces, setWorkspaces] = useState<LedgerWorkspaceDoc[]>([]);
  const [activeWsId, setActiveWsId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<LedgerSubTab>('ledger');

  // New Workspace Creator Modal
  const [showNewWsModal, setShowNewWsModal] = useState(false);
  const [newWsCountry, setNewWsCountry] = useState<LedgerCountryCode>('TR');
  const [newWsDomain, setNewWsDomain] = useState<LedgerDomainMode>('bookkeeping');
  const [newWsName, setNewWsName] = useState('');

  // Ledger filters & selection
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [selectedRecordIds, setSelectedRecordIds] = useState<Set<string>>(new Set());
  const [autoOcrOnMatch, setAutoOcrOnMatch] = useState(false);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);

  // Entities tab UI state
  const [entitySearch, setEntitySearch] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  // Automation tab — Batch Mail-Merge
  const [companyHeader, setCompanyHeader] = useState('pullMyDesk Operations');
  const [batchScope, setBatchScope] = useState<'all' | 'selected'>('all');
  const [customTemplateBytes, setCustomTemplateBytes] = useState<Uint8Array | null>(null);
  const [customTemplateName, setCustomTemplateName] = useState<string>('');
  const [encryptBatchPdfs, setEncryptBatchPdfs] = useState(true);
  const [stampBatchQr, setStampBatchQr] = useState(true);
  const [signBatchX509, setSignBatchX509] = useState(false);
  const [localCerts, setLocalCerts] = useState<LocalSigningCertificate[]>(() => loadLocalCertificates());
  const [selectedCertId, setSelectedCertId] = useState<string>(() => loadLocalCertificates()[0]?.id || '');

  useEffect(() => {
    loadLocalCertificatesAsync()
      .then((loaded) => {
        setLocalCerts(loaded);
        setSelectedCertId((prev) => (prev && loaded.some((c) => c.id === prev) ? prev : loaded[0]?.id || ''));
      })
      .catch(() => {});
  }, []);

  // Split-Screen Visual PDF-to-Row Click-to-Fill Matcher modal
  const [showVisualMatcher, setShowVisualMatcher] = useState(false);

  // Automation tab — Bulk Multi-Page Payroll / Statement Splitter
  const [bulkPdfBytes, setBulkPdfBytes] = useState<Uint8Array | null>(null);
  const [bulkPdfName, setBulkPdfName] = useState('');
  const [bulkMatches, setBulkMatches] = useState<BulkSplitPageMatch[]>([]);
  const [bulkPeriodLabel, setBulkPeriodLabel] = useState(() => new Date().toISOString().slice(0, 7));
  const [encryptSplitPdfs, setEncryptSplitPdfs] = useState(true);

  // Schema editor — quick add column forms
  const [newEntityColLabel, setNewEntityColLabel] = useState('');
  const [newEntityColType, setNewEntityColType] = useState<LedgerColType>('text');
  const [newLedgerColLabel, setNewLedgerColLabel] = useState('');
  const [newLedgerColType, setNewLedgerColType] = useState<LedgerColType>('currency');
  const [newLedgerColFormula, setNewLedgerColFormula] = useState('');

  // Direct OS Disk Folder Sync state (Tauri Native FS + Web FS Access API)
  const [nativeSyncDir, setNativeSyncDir] = useState<string>('');
  const [webDirHandle, setWebDirHandle] = useState<WebDirectoryHandleLike | null>(null);
  const [autoSyncDisk, setAutoSyncDisk] = useState<boolean>(false);
  const [lastSyncedLabel, setLastSyncedLabel] = useState<string>('');
  const autoSyncTimerRef = useRef<number | null>(null);

  // Hidden file inputs
  const matchPdfInputRef = useRef<HTMLInputElement | null>(null);
  const attachRowPdfInputRef = useRef<HTMLInputElement | null>(null);
  const attachTargetRowIdRef = useRef<string | null>(null);
  const importEntitiesCsvRef = useRef<HTMLInputElement | null>(null);
  const importLedgerCsvRef = useRef<HTMLInputElement | null>(null);
  const templatePdfInputRef = useRef<HTMLInputElement | null>(null);
  const bulkSplitPdfInputRef = useRef<HTMLInputElement | null>(null);
  const importCountryPackRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let mounted = true;
    loadAllLedgerWorkspaces().then((list) => {
      if (!mounted) return;
      setWorkspaces(list);
      if (list.length > 0) {
        setActiveWsId(list[0].id);
        setCompanyHeader(list[0].name);
      }
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const activeWs = useMemo(
    () => workspaces.find((w) => w.id === activeWsId) || workspaces[0] || null,
    [workspaces, activeWsId]
  );

  const entityMap = useMemo(() => {
    const m = new Map<string, LedgerRow>();
    if (activeWs) {
      for (const e of activeWs.entities) m.set(e.id, e);
    }
    return m;
  }, [activeWs]);

  const entityRecordCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (activeWs) {
      for (const r of activeWs.records) {
        if (r.entity_id) counts.set(r.entity_id, (counts.get(r.entity_id) || 0) + 1);
      }
    }
    return counts;
  }, [activeWs]);

  const persistWorkspace = (updated: LedgerWorkspaceDoc) => {
    const recomputed: LedgerWorkspaceDoc = {
      ...updated,
      records: updated.records.map((r) => recomputeLedgerRow(r, updated.schema.ledgerColumns)),
      updatedAt: Date.now(),
    };
    setWorkspaces((prev) => prev.map((w) => (w.id === recomputed.id ? recomputed : w)));
    void saveLedgerWorkspace(recomputed);

    // Debounced auto-sync to connected local disk folder when enabled
    if (autoSyncDisk && (nativeSyncDir || webDirHandle)) {
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = window.setTimeout(() => {
        void syncWorkspaceToDisk(recomputed, true);
      }, 650);
    }
  };

  /* -------------------- Direct OS Local Disk Folder Sync -------------------- */
  const syncWorkspaceToDisk = async (targetWs: LedgerWorkspaceDoc, silent = false) => {
    try {
      const files = await buildLedgerFolderSyncFiles(targetWs);
      if (isTauriRuntime()) {
        const slug = targetWs.name.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 32) || 'ledger';
        const dir = nativeSyncDir.trim() || (await getNativeDefaultLedgerDir(slug)) || '';
        if (!dir) throw new Error('Could not resolve local Documents folder.');
        const res = await writeNativeLedgerFolder(dir, files);
        setNativeSyncDir(res.folderPath);
        setLastSyncedLabel(`Synced ${res.writtenFiles} files · ${new Date().toLocaleTimeString()}`);
        if (!silent) {
          onToast(`Synced ${res.writtenFiles} files (+${res.backupCount} .bak) to ${res.folderPath}`);
        }
        return;
      }

      let handle = webDirHandle;
      if (!handle) {
        handle = await pickWebSyncDirectory();
        if (!handle) return;
        setWebDirHandle(handle);
      }
      const res = await writeWebLedgerFolder(handle, files);
      setLastSyncedLabel(`Synced ${res.writtenFiles} files to /${res.folderName}`);
      if (!silent) {
        onToast(`Synced ${res.writtenFiles} files (+${res.backupCount} .bak) to "${res.folderName}"`);
      }
    } catch (err) {
      if (!silent) {
        onToast(err instanceof Error ? err.message : 'Local folder sync failed.');
      }
    }
  };

  const handleReloadFromDiskFolder = async () => {
    if (!activeWs) return;
    try {
      let diskFiles: { relPath: string; bytes: Uint8Array }[] = [];
      let label = '';
      if (isTauriRuntime()) {
        const slug = activeWs.name.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 32) || 'ledger';
        const dir = nativeSyncDir.trim() || (await getNativeDefaultLedgerDir(slug)) || '';
        if (!dir) throw new Error('No native sync folder set.');
        const res = await readNativeLedgerFolder(dir);
        diskFiles = res.files;
        label = res.folderPath;
        setNativeSyncDir(res.folderPath);
      } else {
        let handle = webDirHandle;
        if (!handle) {
          handle = await pickWebSyncDirectory();
          if (!handle) return;
          setWebDirHandle(handle);
        }
        diskFiles = await readWebLedgerFolder(handle);
        label = `/${handle.name}`;
      }

      if (diskFiles.length === 0) {
        onToast('No schema.json / entities.csv / ledger.csv found in selected folder.');
        return;
      }
      const merged = await mergeDiskFolderFilesIntoWorkspace(activeWs, diskFiles);
      persistWorkspace(merged.workspace);
      setLastSyncedLabel(`Reloaded from ${label}`);
      onToast(
        `Reloaded ${merged.workspace.entities.length} entities, ${merged.workspace.records.length} ledger rows & ${merged.importedPdfs} PDF(s) from disk!`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to reload from folder.');
    }
  };

  /* -------------------- Workspace Creation & Switching -------------------- */
  const handleCreateWorkspace = async () => {
    const ws = createStarterWorkspaceForCountry(
      newWsCountry,
      newWsDomain,
      newWsName.trim() || undefined
    );
    ws.records = ws.records.map((r) => recomputeLedgerRow(r, ws.schema.ledgerColumns));
    await saveLedgerWorkspace(ws);
    setWorkspaces((prev) => [ws, ...prev]);
    setActiveWsId(ws.id);
    setCompanyHeader(ws.name);
    setSelectedRecordIds(new Set());
    setBulkMatches([]);
    setBulkPdfBytes(null);
    setShowNewWsModal(false);
    setNewWsName('');
    onToast(`Created ${getCountryFlag(ws.schema.countryCode)} ${ws.name}`);
  };

  const handleDeleteWorkspace = async (id: string) => {
    if (workspaces.length <= 1) {
      onToast('Keep at least one ledger workspace active.');
      return;
    }
    await deleteLedgerWorkspace(id);
    const remaining = workspaces.filter((w) => w.id !== id);
    setWorkspaces(remaining);
    if (activeWsId === id && remaining[0]) {
      setActiveWsId(remaining[0].id);
      setCompanyHeader(remaining[0].name);
    }
    onToast('Workspace deleted.');
  };

  /* -------------------- KPI Summary Computation -------------------- */
  const kpiStats = useMemo(() => {
    if (!activeWs) {
      return {
        entitiesCount: 0,
        recordsCount: 0,
        primaryTotal: 0,
        secondaryTotal: 0,
        incomeTotal: 0,
        expenseTotal: 0,
        unpaidCount: 0,
        linkedPdfCount: 0,
      };
    }
    let primaryTotal = 0;
    let secondaryTotal = 0;
    let incomeTotal = 0;
    let expenseTotal = 0;
    let unpaidCount = 0;
    let linkedPdfCount = 0;

    for (const r of activeWs.records) {
      const pVal = parseNumericCell(r[activeWs.schema.ledgerTotalKey]);
      const sVal = parseNumericCell(r[activeWs.schema.ledgerNetKey]);
      primaryTotal += pVal;
      secondaryTotal += sVal;
      if (r.direction === 'Income') incomeTotal += pVal;
      else expenseTotal += pVal;
      if (r.status === 'Unpaid' || r.status === 'Overdue' || r.status === 'Pending') {
        unpaidCount++;
      }
      if (r.pdf_sha256) linkedPdfCount++;
    }

    return {
      entitiesCount: activeWs.entities.length,
      recordsCount: activeWs.records.length,
      primaryTotal,
      secondaryTotal,
      incomeTotal,
      expenseTotal,
      unpaidCount,
      linkedPdfCount,
    };
  }, [activeWs]);

  const formatMoney = (val: number) => {
    if (!activeWs) return val.toFixed(2);
    return `${activeWs.schema.currencySymbol}${val.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  /* -------------------- Filtered Ledger & Entity Rows -------------------- */
  const filteredRecords = useMemo(() => {
    if (!activeWs) return [];
    const q = ledgerSearch.trim().toLowerCase();
    return activeWs.records.filter((r) => {
      if (statusFilter !== 'ALL' && (r.status || '') !== statusFilter) return false;
      if (entityFilter !== 'ALL' && (r.entity_id || '') !== entityFilter) return false;
      if (!q) return true;
      const ent = entityMap.get(r.entity_id || '');
      const entName = ent ? ent[activeWs.schema.entityPrimaryNameKey] || '' : '';
      const haystack = [
        entName,
        r.pdf_file || '',
        ...Object.values(r),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeWs, ledgerSearch, statusFilter, entityFilter, entityMap]);

  const filteredEntities = useMemo(() => {
    if (!activeWs) return [];
    const q = entitySearch.trim().toLowerCase();
    if (!q) return activeWs.entities;
    return activeWs.entities.filter((e) =>
      Object.values(e).join(' ').toLowerCase().includes(q)
    );
  }, [activeWs, entitySearch]);

  const statusOptions = useMemo(() => {
    if (!activeWs) return [];
    const col = activeWs.schema.ledgerColumns.find((c) => c.key === 'status');
    return col?.options || ['Unpaid', 'Paid', 'Issued', 'Overdue'];
  }, [activeWs]);

  /* -------------------- Row Mutations (Ledger & Entities) -------------------- */
  const handleAddLedgerRow = () => {
    if (!activeWs) return;
    const today = new Date().toISOString().slice(0, 10);
    const row: LedgerRow = {
      id: crypto.randomUUID(),
      entity_id: activeWs.entities[0]?.id || '',
      doc_date: today,
      due_date: today,
      period: today.slice(0, 7),
      doc_no: `${activeWs.schema.domain === 'payroll' ? 'PAY' : 'DOC'}-${String(
        activeWs.records.length + 1
      ).padStart(3, '0')}`,
      pdf_file: '',
      pdf_sha256: '',
    };
    for (const col of activeWs.schema.ledgerColumns) {
      if (row[col.key] === undefined) {
        row[col.key] = col.defaultValue ?? '';
      }
    }
    if (activeWs.schema.domain === 'payroll' && activeWs.entities[0]?.base_salary) {
      row[activeWs.schema.ledgerNetKey] = activeWs.entities[0].base_salary;
    }
    const computed = recomputeLedgerRow(row, activeWs.schema.ledgerColumns);
    persistWorkspace({ ...activeWs, records: [computed, ...activeWs.records] });
  };

  const handleUpdateLedgerCell = (rowId: string, key: string, value: string) => {
    if (!activeWs) return;
    const updatedRecords = activeWs.records.map((r) => {
      if (r.id !== rowId) return r;
      const next: LedgerRow = { ...r, [key]: value };
      // If payroll entity changed and gross_pay is empty/0, auto-seed employee's base_salary
      if (
        key === 'entity_id' &&
        activeWs.schema.domain === 'payroll' &&
        parseNumericCell(next[activeWs.schema.ledgerNetKey]) === 0
      ) {
        const ent = entityMap.get(value);
        if (ent?.base_salary) next[activeWs.schema.ledgerNetKey] = ent.base_salary;
      }
      return recomputeLedgerRow(next, activeWs.schema.ledgerColumns);
    });
    persistWorkspace({ ...activeWs, records: updatedRecords });
  };

  const handleDuplicateLedgerRow = (row: LedgerRow) => {
    if (!activeWs) return;
    const copy: LedgerRow = {
      ...row,
      id: crypto.randomUUID(),
      doc_no: row.doc_no ? `${row.doc_no}-COPY` : '',
      pdf_file: '',
      pdf_sha256: '',
    };
    persistWorkspace({ ...activeWs, records: [copy, ...activeWs.records] });
  };

  const handleDeleteLedgerRows = (ids: string[]) => {
    if (!activeWs) return;
    const delSet = new Set(ids);
    persistWorkspace({
      ...activeWs,
      records: activeWs.records.filter((r) => !delSet.has(r.id)),
    });
    setSelectedRecordIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
  };

  const handleBulkMarkStatus = (status: string) => {
    if (!activeWs || selectedRecordIds.size === 0) return;
    persistWorkspace({
      ...activeWs,
      records: activeWs.records.map((r) =>
        selectedRecordIds.has(r.id) ? { ...r, status } : r
      ),
    });
    onToast(`Updated ${selectedRecordIds.size} row(s) to "${status}".`);
  };

  const handleAddEntity = () => {
    if (!activeWs) return;
    const codePrefix = activeWs.schema.domain === 'payroll' ? 'EMP' : 'ENT';
    const nextNum = String(activeWs.entities.length + 1).padStart(3, '0');
    const ent: LedgerRow = {
      id: crypto.randomUUID(),
      entity_code: `${codePrefix}-${nextNum}`,
    };
    for (const col of activeWs.schema.entityColumns) {
      if (ent[col.key] === undefined) {
        ent[col.key] = col.defaultValue ?? '';
      }
    }
    persistWorkspace({ ...activeWs, entities: [ent, ...activeWs.entities] });
  };

  const handleUpdateEntityCell = (entId: string, key: string, value: string) => {
    if (!activeWs) return;
    persistWorkspace({
      ...activeWs,
      entities: activeWs.entities.map((e) => (e.id === entId ? { ...e, [key]: value } : e)),
    });
  };

  const handleDeleteEntity = (entId: string) => {
    if (!activeWs) return;
    persistWorkspace({
      ...activeWs,
      entities: activeWs.entities.filter((e) => e.id !== entId),
      records: activeWs.records.map((r) =>
        r.entity_id === entId ? { ...r, entity_id: '' } : r
      ),
    });
  };

  /* -------------------- Inbound PDF / ZUGFeRD / XML Matching -------------------- */
  const ingestPdfFilesToLedger = async (files: { name: string; bytes: Uint8Array }[]) => {
    if (!activeWs || files.length === 0) return;
    setBusyMessage(`Matching ${files.length} document(s) to ${activeWs.schema.entityTableName}…`);
    try {
      const createdRows: LedgerRow[] = [];
      let matchedCount = 0;
      let xmlExactCount = 0;
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setBusyMessage(`Parsing & matching (${i + 1}/${files.length}): ${f.name}…`);
        if (f.name.toLowerCase().endsWith('.xml')) {
          const xmlText = new TextDecoder('utf-8').decode(f.bytes);
          const res = await matchStandaloneXmlToNewLedgerRow(xmlText, f.name, activeWs);
          createdRows.push(res.row);
          if (res.row.entity_id) matchedCount++;
          xmlExactCount++;
        } else {
          const res = await matchPdfBytesToNewLedgerRow(
            f.bytes,
            f.name,
            activeWs,
            autoOcrOnMatch
          );
          createdRows.push(res.row);
          if (res.row.entity_id) matchedCount++;
          if (res.extractionSource === 'zugferd-xml') xmlExactCount++;
        }
      }
      persistWorkspace({
        ...activeWs,
        records: [...createdRows, ...activeWs.records],
      });
      onToast(
        `Added ${createdRows.length} ledger row(s) (${matchedCount} entity-matched${
          xmlExactCount > 0 ? `, ${xmlExactCount} via exact ZUGFeRD/UBL XML` : ''
        }).`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Document matching failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleMatchActiveEditorPdf = async () => {
    if (!activePdfBytes) {
      onToast('Open a PDF in the Viewer first, or drop PDF / XML e-Invoice files below.');
      return;
    }
    await ingestPdfFilesToLedger([{ name: activePdfFileName, bytes: activePdfBytes }]);
  };

  const handleUploadPdfsToMatch = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const items: { name: string; bytes: Uint8Array }[] = [];
    for (const f of Array.from(fileList)) {
      const low = f.name.toLowerCase();
      if (!low.endsWith('.pdf') && !low.endsWith('.xml')) continue;
      items.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    }
    await ingestPdfFilesToLedger(items);
  };

  const handleAttachPdfToRow = async (file: File | undefined) => {
    const targetId = attachTargetRowIdRef.current;
    if (!file || !targetId || !activeWs) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const saved = await saveLinkedPdfBlob(file.name, bytes);
      persistWorkspace({
        ...activeWs,
        records: activeWs.records.map((r) =>
          r.id === targetId
            ? { ...r, pdf_file: saved.fileName, pdf_sha256: saved.sha256 }
            : r
        ),
      });
      onToast(`Linked "${saved.fileName}" to ledger row.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to attach PDF.');
    } finally {
      attachTargetRowIdRef.current = null;
    }
  };

  const handleOpenLinkedPdf = async (row: LedgerRow) => {
    if (!row.pdf_sha256) return;
    const stored = await loadLinkedPdfBlob(row.pdf_sha256);
    if (!stored) {
      onToast('Linked PDF binary not found in local IndexedDB vault. Re-attach or re-generate it.');
      return;
    }
    onOpenPdfInViewer(stored.bytes, row.pdf_file || stored.fileName);
  };

  /* -------------------- CSV Import & Export -------------------- */
  const handleImportEntitiesCsv = async (file: File | undefined) => {
    if (!file || !activeWs) return;
    const text = await file.text();
    const parsed = parseCsvText(text);
    if (parsed.rows.length === 0) {
      onToast('CSV file had no data rows.');
      return;
    }
    const colKeys = activeWs.schema.entityColumns.map((c) => c.key);
    const labelToKey = new Map<string, string>();
    for (const col of activeWs.schema.entityColumns) {
      labelToKey.set(col.key.toLowerCase(), col.key);
      labelToKey.set(col.label.toLowerCase(), col.key);
    }

    const imported: LedgerRow[] = parsed.rows.map((raw, idx) => {
      const row: LedgerRow = {
        id: raw.id || crypto.randomUUID(),
        entity_code:
          raw.entity_code ||
          `${activeWs.schema.domain === 'payroll' ? 'EMP' : 'ENT'}-${String(
            activeWs.entities.length + idx + 1
          ).padStart(3, '0')}`,
      };
      for (const [hdr, val] of Object.entries(raw)) {
        const mappedKey = labelToKey.get(hdr.trim().toLowerCase());
        if (mappedKey) row[mappedKey] = val;
      }
      for (const k of colKeys) {
        if (row[k] === undefined) row[k] = '';
      }
      return row;
    });

    persistWorkspace({ ...activeWs, entities: [...imported, ...activeWs.entities] });
    onToast(`Imported ${imported.length} rows into ${activeWs.schema.entityTableName}.`);
  };

  const handleImportLedgerCsv = async (file: File | undefined) => {
    if (!file || !activeWs) return;
    const text = await file.text();
    const parsed = parseCsvText(text);
    if (parsed.rows.length === 0) {
      onToast('CSV file had no data rows.');
      return;
    }
    const labelToKey = new Map<string, string>();
    for (const col of activeWs.schema.ledgerColumns) {
      labelToKey.set(col.key.toLowerCase(), col.key);
      labelToKey.set(col.label.toLowerCase(), col.key);
    }
    const nameToEntityId = new Map<string, string>();
    for (const e of activeWs.entities) {
      const nm = (e[activeWs.schema.entityPrimaryNameKey] || '').trim().toLowerCase();
      if (nm) nameToEntityId.set(nm, e.id);
      if (e.entity_code) nameToEntityId.set(e.entity_code.trim().toLowerCase(), e.id);
    }

    const imported: LedgerRow[] = parsed.rows.map((raw) => {
      let matchedEntityId = raw.entity_id || '';
      if (!matchedEntityId && raw.entity_name) {
        matchedEntityId = nameToEntityId.get(raw.entity_name.trim().toLowerCase()) || '';
      }
      const row: LedgerRow = {
        id: raw.id || crypto.randomUUID(),
        entity_id: matchedEntityId,
        pdf_file: raw.pdf_file || '',
        pdf_sha256: raw.pdf_sha256 || '',
      };
      for (const [hdr, val] of Object.entries(raw)) {
        const mappedKey = labelToKey.get(hdr.trim().toLowerCase());
        if (mappedKey) row[mappedKey] = val;
      }
      for (const col of activeWs.schema.ledgerColumns) {
        if (row[col.key] === undefined) row[col.key] = col.defaultValue ?? '';
      }
      return recomputeLedgerRow(row, activeWs.schema.ledgerColumns);
    });

    persistWorkspace({ ...activeWs, records: [...imported, ...activeWs.records] });
    onToast(`Imported ${imported.length} ledger rows.`);
  };

  const handleExportEntitiesCsv = () => {
    if (!activeWs) return;
    const bytes = exportEntitiesCsvBytes(activeWs);
    triggerBytesDownload(bytes, `${activeWs.schema.countryCode.toLowerCase()}-entities.csv`, 'text/csv;charset=utf-8');
    onToast('Downloaded entities.csv (Excel UTF-8 BOM).');
  };

  const handleExportLedgerCsv = () => {
    if (!activeWs) return;
    const bytes = exportLedgerCsvBytes(activeWs);
    triggerBytesDownload(bytes, `${activeWs.schema.countryCode.toLowerCase()}-ledger.csv`, 'text/csv;charset=utf-8');
    onToast('Downloaded ledger.csv (Excel UTF-8 BOM).');
  };

  const handleExportAccountantCsv = () => {
    if (!activeWs) return;
    const bytes = exportAccountantCsvBytes(activeWs);
    triggerBytesDownload(
      bytes,
      `accountant-${activeWs.schema.countryCode.toLowerCase()}-${activeWs.schema.domain}.csv`,
      'text/csv;charset=utf-8'
    );
    onToast(`Downloaded ${activeWs.schema.accountantExport.formatName}.`);
  };

  const handleExportFullZip = async () => {
    if (!activeWs) return;
    setBusyMessage('Packaging portable CSVs + schema.json + linked PDFs into .ZIP…');
    try {
      const zip = await exportPortableWorkspaceZipBytes(activeWs);
      const safeName = activeWs.name.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 32);
      triggerBytesDownload(zip, `${safeName}_portable_backup.zip`, 'application/zip');
      onToast('Exported complete portable workspace .ZIP!');
    } finally {
      setBusyMessage(null);
    }
  };

  /* -------------------- Batch Mail-Merge Generator -------------------- */
  const handleRunBatchMailMerge = async () => {
    if (!activeWs) return;
    const targetIds =
      batchScope === 'selected' && selectedRecordIds.size > 0
        ? Array.from(selectedRecordIds)
        : activeWs.records.map((r) => r.id);

    if (targetIds.length === 0) {
      onToast('No ledger rows to generate PDFs for.');
      return;
    }

    setBusyMessage(`Generating ${targetIds.length} PDF(s)…`);
    try {
      const chosenCert = signBatchX509
        ? localCerts.find((c) => c.id === selectedCertId) || localCerts[0] || null
        : null;
      const res = await generateBatchPdfsFromLedger(activeWs, targetIds, {
        companyHeader: companyHeader.trim() || activeWs.name,
        customTemplateBytes,
        encryptWithEntityPassword: encryptBatchPdfs,
        stampVerificationQr: stampBatchQr,
        signingCertificate: chosenCert,
        onProgress: (m) => setBusyMessage(m),
      });
      persistWorkspace({ ...activeWs, records: res.updatedRecords });
      triggerBytesDownload(
        res.zipBytes,
        `${activeWs.schema.domain}_${activeWs.schema.countryCode.toLowerCase()}_batch_pdfs.zip`,
        'application/zip'
      );
      const extras = [
        res.qrStampedCount > 0 ? `${res.qrStampedCount} QR` : '',
        res.signedCount > 0 ? `${res.signedCount} X.509 signed` : '',
        res.encryptedCount > 0 ? `${res.encryptedCount} encrypted` : '',
      ].filter(Boolean);
      onToast(
        `Generated & linked ${res.generatedCount} PDF(s)${
          extras.length > 0 ? ` (${extras.join(', ')})` : ''
        }.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Batch PDF generation failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  /* -------------------- Bulk Multi-Page Payroll / Statement Splitter -------------------- */
  const handleUploadBulkSplitPdf = async (file: File | undefined) => {
    if (!file || !activeWs) return;
    setBusyMessage(`Scanning every page of "${file.name}" against ${activeWs.schema.entityTableName}…`);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const matches = await analyzeBulkPdfPagesForEntities(bytes, activeWs);
      setBulkPdfBytes(bytes);
      setBulkPdfName(file.name);
      setBulkMatches(matches);
      const hitCount = matches.filter((m) => !!m.matchedEntityId).length;
      onToast(`Analyzed ${matches.length} page(s): ${hitCount} auto-matched.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to analyze bulk PDF.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRunBulkSplit = async () => {
    if (!activeWs || !bulkPdfBytes || bulkMatches.length === 0) return;
    setBusyMessage('Splitting bulk PDF into individual records…');
    try {
      const res = await executeBulkPdfSplitToLedger(bulkPdfBytes, bulkMatches, activeWs, {
        periodLabel: bulkPeriodLabel.trim() || new Date().toISOString().slice(0, 7),
        encryptWithEntityPassword: encryptSplitPdfs,
        onProgress: (m) => setBusyMessage(m),
      });
      persistWorkspace({
        ...activeWs,
        records: [...res.newLedgerRows, ...activeWs.records],
      });
      triggerBytesDownload(
        res.zipBytes,
        `split_${activeWs.schema.domain}_${bulkPeriodLabel || 'batch'}.zip`,
        'application/zip'
      );
      onToast(
        `Split into ${res.splitCount} PDF(s), logged to ledger.csv${
          res.encryptedCount > 0 ? ` (${res.encryptedCount} password-locked)` : ''
        }!`
      );
      setSubTab('ledger');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bulk PDF split failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  /* -------------------- Schema & Formula Customization -------------------- */
  const updateSchema = (updater: (s: LedgerWorkspaceSchema) => LedgerWorkspaceSchema) => {
    if (!activeWs) return;
    persistWorkspace({
      ...activeWs,
      schema: updater(activeWs.schema),
    });
  };

  const handleAddEntityColumn = () => {
    if (!activeWs || !newEntityColLabel.trim()) return;
    const key = newEntityColLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!key || activeWs.schema.entityColumns.some((c) => c.key === key)) {
      onToast('Column key already exists or is invalid.');
      return;
    }
    const col: LedgerColumnDef = {
      key,
      label: newEntityColLabel.trim(),
      type: newEntityColType,
      widthPx: 140,
    };
    updateSchema((s) => ({ ...s, entityColumns: [...s.entityColumns, col] }));
    setNewEntityColLabel('');
    onToast(`Added entity column "${col.label}".`);
  };

  const handleAddLedgerColumn = () => {
    if (!activeWs || !newLedgerColLabel.trim()) return;
    const key = newLedgerColLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!key || activeWs.schema.ledgerColumns.some((c) => c.key === key)) {
      onToast('Column key already exists or is invalid.');
      return;
    }
    const col: LedgerColumnDef = {
      key,
      label: newLedgerColLabel.trim(),
      type: newLedgerColType,
      formula: newLedgerColType === 'formula' ? newLedgerColFormula.trim() || '0' : undefined,
      defaultValue: newLedgerColType === 'currency' || newLedgerColType === 'number' ? '0' : '',
      widthPx: 130,
    };
    updateSchema((s) => ({ ...s, ledgerColumns: [...s.ledgerColumns, col] }));
    setNewLedgerColLabel('');
    setNewLedgerColFormula('');
    onToast(`Added ledger column "${col.label}".`);
  };

  const handleExportCountryPack = () => {
    if (!activeWs) return;
    const json = JSON.stringify(activeWs.schema, null, 2);
    triggerBytesDownload(
      new TextEncoder().encode(json),
      `${activeWs.schema.countryCode.toLowerCase()}-${activeWs.schema.domain}.countrypack.json`,
      'application/json'
    );
    onToast('Exported editable .countrypack.json!');
  };

  const handleImportCountryPack = async (file: File | undefined) => {
    if (!file || !activeWs) return;
    try {
      const parsed = JSON.parse(await file.text()) as LedgerWorkspaceSchema;
      if (!Array.isArray(parsed.entityColumns) || !Array.isArray(parsed.ledgerColumns)) {
        throw new Error('Invalid .countrypack.json schema file.');
      }
      persistWorkspace({ ...activeWs, schema: parsed });
      onToast(`Applied country pack "${parsed.countryLabel}" (${parsed.domain})!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to import country pack.');
    }
  };

  if (loading || !activeWs) {
    return (
      <div className="ledger-loading-shell">
        <Database size={28} />
        <span>{t.lgLoadingLocalCsvLedger}</span>
      </div>
    );
  }

  const allFilteredSelected =
    filteredRecords.length > 0 && filteredRecords.every((r) => selectedRecordIds.has(r.id));

  return (
    <div className="ledger-studio-shell">
      {/* Hidden file inputs */}
      <input
        ref={matchPdfInputRef}
        type="file"
        accept="application/pdf,.pdf,application/xml,text/xml,.xml"
        multiple
        hidden
        onChange={(e) => {
          void handleUploadPdfsToMatch(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={attachRowPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          void handleAttachPdfToRow(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={importEntitiesCsvRef}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={(e) => {
          void handleImportEntitiesCsv(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={importLedgerCsvRef}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={(e) => {
          void handleImportLedgerCsv(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={templatePdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            setCustomTemplateBytes(new Uint8Array(await f.arrayBuffer()));
            setCustomTemplateName(f.name);
            onToast(`Loaded AcroForm template "${f.name}".`);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={bulkSplitPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          void handleUploadBulkSplitPdf(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={importCountryPackRef}
        type="file"
        accept=".json,.countrypack.json"
        hidden
        onChange={(e) => {
          void handleImportCountryPack(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* ==================== LEFT SIDEBAR ==================== */}
      <aside className="ledger-sidebar">
        <div className="ledger-sidebar-head">
          <div className="ledger-brand-row">
            <Database size={18} />
            <strong>{t.lgCsvLedgerStudio}</strong>
          </div>
          <button
            className="btn-primary-xs"
            onClick={() => setShowNewWsModal(true)}
            title={t.lgCreateNewCountryBookkeeping}
          >
            <FolderPlus size={14} /> New
          </button>
        </div>

        <div className="ledger-ws-list">
          {workspaces.map((ws) => {
            const active = ws.id === activeWs.id;
            return (
              <div
                key={ws.id}
                className={`ledger-ws-item ${active ? 'active' : ''}`}
                onClick={() => {
                  setActiveWsId(ws.id);
                  setCompanyHeader(ws.name);
                  setSelectedRecordIds(new Set());
                  setStatusFilter('ALL');
                  setEntityFilter('ALL');
                }}
              >
                <div className="ledger-ws-item-top">
                  <span className="ledger-ws-flag">{getCountryFlag(ws.schema.countryCode)}</span>
                  <span className="ledger-ws-title">{ws.name}</span>
                  {workspaces.length > 1 && (
                    <button
                      className="ledger-ws-del"
                      title={t.lgDeleteWorkspace}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteWorkspace(ws.id);
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <div className="ledger-ws-meta">
                  <span className={`ledger-domain-pill ${ws.schema.domain}`}>
                    {ws.schema.domain === 'payroll' ? 'HR / Payroll' : 'Bookkeeping'}
                  </span>
                  <span>
                    {ws.entities.length} {ws.schema.domain === 'payroll' ? 'staff' : 'entities'} ·{' '}
                    {ws.records.length} rows
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Live KPI Summary Cards */}
        <div className="ledger-kpi-grid">
          <div className="ledger-kpi-card">
            <span className="ledger-kpi-label">
              {activeWs.schema.domain === 'payroll' ? 'Total Net Pay' : 'Total Ledger Volume'}
            </span>
            <strong className="ledger-kpi-value">{formatMoney(kpiStats.primaryTotal)}</strong>
          </div>
          {activeWs.schema.domain === 'bookkeeping' ? (
            <>
              <div className="ledger-kpi-card">
                <span className="ledger-kpi-label">{t.lgIncome}</span>
                <strong className="ledger-kpi-value positive">{formatMoney(kpiStats.incomeTotal)}</strong>
              </div>
              <div className="ledger-kpi-card">
                <span className="ledger-kpi-label">{t.lgExpenses}</span>
                <strong className="ledger-kpi-value negative">{formatMoney(kpiStats.expenseTotal)}</strong>
              </div>
            </>
          ) : (
            <div className="ledger-kpi-card">
              <span className="ledger-kpi-label">{t.lgTotalGrossPayroll}</span>
              <strong className="ledger-kpi-value">{formatMoney(kpiStats.secondaryTotal)}</strong>
            </div>
          )}
          <div className="ledger-kpi-card compact">
            <span className="ledger-kpi-label">{t.lgLinkedPdfs}</span>
            <strong>
              {kpiStats.linkedPdfCount} / {kpiStats.recordsCount}
            </strong>
          </div>
          <div className="ledger-kpi-card compact">
            <span className="ledger-kpi-label">{t.lgPendingUnpaid}</span>
            <strong>{kpiStats.unpaidCount}</strong>
          </div>
        </div>

        {/* Live OS Local Disk Folder Sync */}
        {(isTauriRuntime() || isWebDirectorySyncSupported()) && (
          <div className="ledger-sync-box">
            <div className="ledger-section-label">
              <HardDrive size={11} style={{ marginRight: 4, verticalAlign: 'middle' }} />
              Live Disk Folder Sync
            </div>
            {isTauriRuntime() ? (
              <input
                type="text"
                className="ledger-sync-path-input"
                placeholder={t.lgDocumentsLocalpdfLedger}
                value={nativeSyncDir}
                onChange={(e) => setNativeSyncDir(e.target.value)}
                title={t.lgTargetOsFolderFor}
              />
            ) : (
              <div className="ledger-sync-folder-pill">
                <FolderOpen size={12} />
                <span>{webDirHandle ? `Connected: /${webDirHandle.name}` : 'No folder linked yet'}</span>
              </div>
            )}
            <div className="ledger-sync-btn-row">
              <button
                className="ledger-export-btn accent"
                onClick={() => void syncWorkspaceToDisk(activeWs)}
                title={t.lgWriteSchemaJsonEntities}
              >
                <HardDrive size={13} /> Sync Now
              </button>
              <button
                className="ledger-export-btn"
                onClick={() => void handleReloadFromDiskFolder()}
                title={t.lgPullExternalExcelLibreoffice}
              >
                <RefreshCw size={13} /> Reload
              </button>
            </div>
            <label className="ledger-inline-check">
              <input
                type="checkbox"
                checked={autoSyncDisk}
                onChange={(e) => setAutoSyncDisk(e.target.checked)}
              />
              <span>{t.lgAutoSyncCsvsOn}</span>
            </label>
            {lastSyncedLabel && <div className="ledger-sync-stamp">{lastSyncedLabel}</div>}
          </div>
        )}

        {/* Portable CSV / Accountant / ZIP Export Panel */}
        <div className="ledger-export-stack">
          <div className="ledger-section-label">{t.lgZeroLockInPortable}</div>
          <button className="ledger-export-btn" onClick={handleExportEntitiesCsv}>
            <FileSpreadsheet size={14} /> Export entities.csv
          </button>
          <button className="ledger-export-btn" onClick={handleExportLedgerCsv}>
            <FileSpreadsheet size={14} /> Export ledger.csv
          </button>
          <button className="ledger-export-btn accent" onClick={handleExportAccountantCsv}>
            <Download size={14} /> {activeWs.schema.accountantExport.formatName}
          </button>
          <button className="ledger-export-btn primary" onClick={() => void handleExportFullZip()}>
            <Archive size={14} /> Full Backup .ZIP (CSVs + PDFs)
          </button>
        </div>
      </aside>

      {/* ==================== MAIN WORKSPACE AREA ==================== */}
      <section
        className={`ledger-main-pane ${isDraggingPdf ? 'drag-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingPdf(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setIsDraggingPdf(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingPdf(false);
          if (e.dataTransfer.files?.length) {
            void handleUploadPdfsToMatch(e.dataTransfer.files);
          }
        }}
      >
        {/* Top Sub-Navigation Header */}
        <header className="ledger-main-header">
          <div className="ledger-header-title">
            <span className="ledger-header-flag">{getCountryFlag(activeWs.schema.countryCode)}</span>
            <div>
              <h2>{activeWs.name}</h2>
              <span className="ledger-header-sub">
                {activeWs.schema.countryLabel} · {activeWs.schema.currency} · Delimiter{' '}
                <code>{activeWs.schema.csvDelimiter}</code> · 100% Local IndexedDB + Plain CSV
              </span>
            </div>
          </div>

          <div className="ledger-subtabs" role="tablist">
            <button
              className={`ledger-subtab-btn ${subTab === 'ledger' ? 'active' : ''}`}
              onClick={() => setSubTab('ledger')}
            >
              <FileCheck2 size={14} />
              <span>{activeWs.schema.ledgerTableName}</span>
              <span className="ledger-count-badge">{activeWs.records.length}</span>
            </button>
            <button
              className={`ledger-subtab-btn ${subTab === 'entities' ? 'active' : ''}`}
              onClick={() => setSubTab('entities')}
            >
              {activeWs.schema.domain === 'payroll' ? <Users size={14} /> : <Building2 size={14} />}
              <span>{activeWs.schema.entityTableName}</span>
              <span className="ledger-count-badge">{activeWs.entities.length}</span>
            </button>
            <button
              className={`ledger-subtab-btn ${subTab === 'reports' ? 'active' : ''}`}
              onClick={() => setSubTab('reports')}
            >
              <BarChart3 size={14} />
              <span>{t.lgReportsAmpStatements}</span>
            </button>
            <button
              className={`ledger-subtab-btn ${subTab === 'reconcile' ? 'active' : ''}`}
              onClick={() => setSubTab('reconcile')}
            >
              <Landmark size={14} />
              <span>{t.lgBankReconcile}</span>
            </button>
            <button
              className={`ledger-subtab-btn ${subTab === 'automation' ? 'active' : ''}`}
              onClick={() => setSubTab('automation')}
            >
              <Wand2 size={14} />
              <span>{t.lgBatchPdfAmpSplitter}</span>
            </button>
            <button
              className={`ledger-subtab-btn ${subTab === 'schema' ? 'active' : ''}`}
              onClick={() => setSubTab('schema')}
            >
              <Settings2 size={14} />
              <span>{t.lgSchemaFormulas}</span>
            </button>
          </div>
        </header>

        {busyMessage && (
          <div className="ledger-busy-banner">
            <Sparkles size={15} className="spin" />
            <span>{busyMessage}</span>
          </div>
        )}

        {/* ==================== SUB-TAB 1: LEDGER CSV & PDF MATCHER ==================== */}
        {subTab === 'ledger' && (
          <div className="ledger-tab-body">
            <div className="ledger-action-bar">
              <div className="ledger-action-group">
                <button className="btn-primary-sm" onClick={handleAddLedgerRow}>
                  <Plus size={14} /> {t.lgAddRow}
                </button>
                <button
                  className="btn-accent-sm"
                  onClick={() => setShowVisualMatcher(true)}
                  disabled={!!busyMessage}
                  title={t.lgOpenSplitScreenPdf}
                >
                  <Crosshair size={14} /> Visual Split Matcher
                </button>
                <button
                  className="btn-secondary-sm"
                  onClick={() => void handleMatchActiveEditorPdf()}
                  disabled={!activePdfBytes || !!busyMessage}
                  title={
                    activePdfBytes
                      ? `Parse & match "${activePdfFileName}" to ${activeWs.schema.entityTableName}`
                      : 'Open a PDF in Viewer first'
                  }
                >
                  <Sparkles size={14} /> Match Active PDF
                </button>
                <button
                  className="btn-secondary-sm"
                  onClick={() => matchPdfInputRef.current?.click()}
                  disabled={!!busyMessage}
                  title={t.lgMatchPdfBillsHybrid}
                >
                  <FileUp size={14} /> Match PDF / XML
                </button>
                <label className="ledger-inline-check" title={t.lgRunLocalTesseractOcr}>
                  <input
                    type="checkbox"
                    checked={autoOcrOnMatch}
                    onChange={(e) => setAutoOcrOnMatch(e.target.checked)}
                  />
                  <span>Auto-OCR</span>
                </label>
                <button
                  className="btn-secondary-sm"
                  onClick={() => importLedgerCsvRef.current?.click()}
                >
                  <Upload size={14} /> Import CSV
                </button>
              </div>

              <div className="ledger-filter-group">
                <div className="ledger-search-box">
                  <Search size={13} />
                  <input
                    type="text"
                    placeholder={t.lgSearchLedger}
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                  />
                </div>
                <select
                  className="ledger-select-sm"
                  value={entityFilter}
                  onChange={(e) => setEntityFilter(e.target.value)}
                >
                  <option value="ALL">All {activeWs.schema.entityTableName}</option>
                  {activeWs.entities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent[activeWs.schema.entityPrimaryNameKey] || ent.entity_code || ent.id.slice(0, 6)}
                    </option>
                  ))}
                </select>
                <select
                  className="ledger-select-sm"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">{t.lgAllStatuses}</option>
                  {statusOptions.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedRecordIds.size > 0 && (
              <div className="ledger-bulk-bar">
                <span>
                  <strong>{selectedRecordIds.size}</strong> row(s) selected
                </span>
                <div className="ledger-bulk-actions">
                  <button
                    className="btn-accent-sm"
                    onClick={() => {
                      setBatchScope('selected');
                      setSubTab('automation');
                    }}
                  >
                    <Wand2 size={13} /> Generate PDFs for Selected
                  </button>
                  <button className="btn-secondary-sm" onClick={() => handleBulkMarkStatus('Paid')}>
                    <CheckCircle2 size={13} /> Mark Paid
                  </button>
                  <button
                    className="btn-danger-sm"
                    onClick={() => handleDeleteLedgerRows(Array.from(selectedRecordIds))}
                  >
                    <Trash2 size={13} /> Delete Selected
                  </button>
                </div>
              </div>
            )}

            <div className="ledger-table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th className="col-check">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedRecordIds(new Set(filteredRecords.map((r) => r.id)));
                          } else {
                            setSelectedRecordIds(new Set());
                          }
                        }}
                      />
                    </th>
                    <th style={{ minWidth: 195 }}>
                      {activeWs.schema.domain === 'payroll' ? 'Employee (entities.csv)' : 'Entity (entities.csv)'}
                    </th>
                    {activeWs.schema.ledgerColumns.map((col) => (
                      <th
                        key={col.key}
                        style={{ minWidth: col.widthPx || 120 }}
                        title={col.formula ? `Formula: ${col.formula}` : col.key}
                      >
                        <div className="ledger-th-inner">
                          <span>{col.label}</span>
                          {col.type === 'formula' && <span className="ledger-fx-badge">ƒx</span>}
                        </div>
                      </th>
                    ))}
                    <th style={{ minWidth: 195 }}>{t.lgLinkedPdf}</th>
                    <th className="col-actions">{t.lgActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={activeWs.schema.ledgerColumns.length + 4} className="ledger-empty-cell">
                        No ledger records match your filter. Click <strong>{t.lgAddRow}</strong> or drag-and-drop invoice/pay-stub PDFs anywhere here.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((row) => {
                      const isChecked = selectedRecordIds.has(row.id);
                      return (
                        <tr key={row.id} className={isChecked ? 'selected' : ''}>
                          <td className="col-check">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                setSelectedRecordIds((prev) => {
                                  const next = new Set(prev);
                                  if (e.target.checked) next.add(row.id);
                                  else next.delete(row.id);
                                  return next;
                                });
                              }}
                            />
                          </td>
                          <td>
                            <select
                              className={`ledger-cell-select ${!row.entity_id ? 'unmatched' : ''}`}
                              value={row.entity_id || ''}
                              onChange={(e) => handleUpdateLedgerCell(row.id, 'entity_id', e.target.value)}
                            >
                              <option value="">{t.lgUnmatchedEntity}</option>
                              {activeWs.entities.map((ent) => (
                                <option key={ent.id} value={ent.id}>
                                  {ent.entity_code ? `[${ent.entity_code}] ` : ''}
                                  {ent[activeWs.schema.entityPrimaryNameKey] || 'Unnamed'}
                                </option>
                              ))}
                            </select>
                          </td>
                          {activeWs.schema.ledgerColumns.map((col) => {
                            const val = row[col.key] ?? '';
                            if (col.type === 'formula') {
                              return (
                                <td
                                  key={col.key}
                                  className={`ledger-formula-cell ${
                                    col.key === activeWs.schema.ledgerTotalKey ? 'total-col' : ''
                                  }`}
                                  title={`Auto-computed: ${col.formula}`}
                                >
                                  <span>
                                    {activeWs.schema.currencySymbol}
                                    {val || '0.00'}
                                  </span>
                                </td>
                              );
                            }
                            if (col.type === 'select' && col.options) {
                              return (
                                <td key={col.key}>
                                  <select
                                    className="ledger-cell-select"
                                    value={val}
                                    onChange={(e) => handleUpdateLedgerCell(row.id, col.key, e.target.value)}
                                  >
                                    {col.options.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              );
                            }
                            return (
                              <td key={col.key}>
                                <input
                                  className={`ledger-cell-input ${
                                    col.type === 'currency' || col.type === 'number' ? 'numeric' : ''
                                  }`}
                                  type={col.type === 'date' ? 'date' : 'text'}
                                  value={val}
                                  onChange={(e) => handleUpdateLedgerCell(row.id, col.key, e.target.value)}
                                />
                              </td>
                            );
                          })}
                          <td>
                            <div className="ledger-pdf-cell">
                              {row.pdf_sha256 ? (
                                <button
                                  className="ledger-pdf-pill"
                                  title={`Open "${row.pdf_file}" in pullMyDesk Viewer`}
                                  onClick={() => void handleOpenLinkedPdf(row)}
                                >
                                  <FileText size={12} />
                                  <span>{row.pdf_file || 'Open PDF'}</span>
                                </button>
                              ) : (
                                <span className="ledger-pdf-none">{t.lgNoPdf}</span>
                              )}
                              <button
                                className="ledger-icon-btn"
                                title={t.lgAttachOrReplaceLinked}
                                onClick={() => {
                                  attachTargetRowIdRef.current = row.id;
                                  attachRowPdfInputRef.current?.click();
                                }}
                              >
                                <Paperclip size={13} />
                              </button>
                            </div>
                          </td>
                          <td className="col-actions">
                            <button
                              className="ledger-icon-btn"
                              title={t.lgDuplicateRow}
                              onClick={() => handleDuplicateLedgerRow(row)}
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              className="ledger-icon-btn danger"
                              title={t.lgDeleteRow}
                              onClick={() => handleDeleteLedgerRows([row.id])}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== SUB-TAB 2: ENTITIES CSV ==================== */}
        {subTab === 'entities' && (
          <div className="ledger-tab-body">
            <div className="ledger-action-bar">
              <div className="ledger-action-group">
                <button className="btn-primary-sm" onClick={handleAddEntity}>
                  <Plus size={14} /> Add {activeWs.schema.domain === 'payroll' ? 'Employee' : 'Customer / Vendor'}
                </button>
                <button
                  className="btn-secondary-sm"
                  onClick={() => importEntitiesCsvRef.current?.click()}
                >
                  <Upload size={14} /> Import entities.csv
                </button>
                <button
                  className="btn-secondary-sm"
                  onClick={() => setShowPasswords((v) => !v)}
                  title={t.lgShowOrMaskPdf}
                >
                  {showPasswords ? <EyeOff size={14} /> : <Eye size={14} />}
                  {showPasswords ? 'Hide PDF Passwords' : 'Reveal PDF Passwords'}
                </button>
              </div>
              <div className="ledger-filter-group">
                <div className="ledger-search-box">
                  <Search size={13} />
                  <input
                    type="text"
                    placeholder={`Search ${activeWs.schema.entityTableName.toLowerCase()}…`}
                    value={entitySearch}
                    onChange={(e) => setEntitySearch(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="ledger-table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    {activeWs.schema.entityColumns.map((col) => (
                      <th key={col.key} style={{ minWidth: col.widthPx || 140 }} title={col.key}>
                        <div className="ledger-th-inner">
                          {col.type === 'password' && <KeyRound size={12} />}
                          <span>{col.label}</span>
                        </div>
                      </th>
                    ))}
                    <th style={{ minWidth: 95 }}>{t.lgLedgerRows}</th>
                    <th className="col-actions">{t.lgActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntities.map((ent) => {
                    const count = entityRecordCounts.get(ent.id) || 0;
                    return (
                      <tr key={ent.id}>
                        {activeWs.schema.entityColumns.map((col) => {
                          const val = ent[col.key] ?? '';
                          if (col.type === 'select' && col.options) {
                            return (
                              <td key={col.key}>
                                <select
                                  className="ledger-cell-select"
                                  value={val}
                                  onChange={(e) => handleUpdateEntityCell(ent.id, col.key, e.target.value)}
                                >
                                  {col.options.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            );
                          }
                          return (
                            <td key={col.key}>
                              <input
                                className={`ledger-cell-input ${
                                  col.type === 'currency' || col.type === 'number' ? 'numeric' : ''
                                }`}
                                type={
                                  col.type === 'password' && !showPasswords
                                    ? 'password'
                                    : col.type === 'date'
                                      ? 'date'
                                      : 'text'
                                }
                                value={val}
                                onChange={(e) => handleUpdateEntityCell(ent.id, col.key, e.target.value)}
                              />
                            </td>
                          );
                        })}
                        <td>
                          <button
                            className="ledger-count-link"
                            onClick={() => {
                              setEntityFilter(ent.id);
                              setSubTab('ledger');
                            }}
                            title={t.lgFilterLedgerByThis}
                          >
                            {count} record{count === 1 ? '' : 's'}
                          </button>
                        </td>
                        <td className="col-actions">
                          <button
                            className="ledger-icon-btn danger"
                            title={t.lgDeleteEntity}
                            onClick={() => handleDeleteEntity(ent.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== SUB-TAB 2B: REPORTS, TAX RETURN, AGING & STATEMENTS ==================== */}
        {subTab === 'reports' && (
          <LedgerReportsAndStatementsTab
            workspace={activeWs}
            companyHeader={companyHeader}
            onMarkRowPaid={(rowId) => {
              persistWorkspace({
                ...activeWs,
                records: activeWs.records.map((r) =>
                  r.id === rowId ? { ...r, status: 'Paid' } : r
                ),
              });
              onToast('Marked overdue item as Paid.');
            }}
            onOpenPdfInViewer={onOpenPdfInViewer}
            onToast={onToast}
          />
        )}

        {/* ==================== SUB-TAB 2C: BANK STATEMENT CSV AUTO-RECONCILIATION ==================== */}
        {subTab === 'reconcile' && (
          <LedgerBankReconcileTab
            workspace={activeWs}
            onApplyReconciledRecords={(updatedRecords) => {
              persistWorkspace({ ...activeWs, records: updatedRecords });
            }}
            onToast={onToast}
          />
        )}

        {/* ==================== SUB-TAB 3: BATCH PDF MAIL-MERGE & PAYROLL SPLITTER ==================== */}
        {subTab === 'automation' && (
          <div className="ledger-tab-body ledger-automation-grid">
            {/* Section A: Batch Generate Invoices / Pay Stubs */}
            <div className="ledger-auto-card">
              <div className="ledger-auto-head">
                <Wand2 size={18} />
                <div>
                  <h3>
                    {activeWs.schema.domain === 'payroll'
                      ? 'Batch Pay-Stub PDF Mail-Merge'
                      : 'Batch Invoice / Bill Summary PDF Generator'}
                  </h3>
                  <p>
                    Generates clean A4 PDFs (or fills your custom AcroForm PDF template) for every ledger row,
                    links them back into <code>ledger.csv</code>, and bundles a `.ZIP` archive.
                  </p>
                </div>
              </div>

              <div className="ledger-form-grid">
                <label className="ledger-field">
                  <span>{t.lgCompanySenderBannerTitle}</span>
                  <input
                    type="text"
                    value={companyHeader}
                    onChange={(e) => setCompanyHeader(e.target.value)}
                    placeholder={t.lgAcmeCorpPayrollFinance}
                  />
                </label>

                <label className="ledger-field">
                  <span>{t.lgRowsToGenerate}</span>
                  <select
                    value={batchScope}
                    onChange={(e) => setBatchScope(e.target.value as 'all' | 'selected')}
                  >
                    <option value="all">All Ledger Rows ({activeWs.records.length})</option>
                    <option value="selected" disabled={selectedRecordIds.size === 0}>
                      Selected Ledger Rows ({selectedRecordIds.size})
                    </option>
                  </select>
                </label>

                <div className="ledger-field">
                  <span>{t.lgPdfLayoutTemplate}</span>
                  <div className="ledger-template-row">
                    <button
                      className="btn-secondary-sm"
                      onClick={() => templatePdfInputRef.current?.click()}
                    >
                      <FileUp size={13} />{' '}
                      {customTemplateName ? `Template: ${customTemplateName}` : 'Upload AcroForm .PDF (Optional)'}
                    </button>
                    {customTemplateBytes && (
                      <button
                        className="ledger-icon-btn danger"
                        title={t.lgRevertToBuiltIn}
                        onClick={() => {
                          setCustomTemplateBytes(null);
                          setCustomTemplateName('');
                        }}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  <small className="ledger-hint">
                    Default uses built-in vector layout. Custom AcroForm field names match your column keys (e.g.{' '}
                    <code>{activeWs.schema.entityPrimaryNameKey}</code>,{' '}
                    <code>{activeWs.schema.ledgerTotalKey}</code>).
                  </small>
                </div>

                <label className="ledger-check-card">
                  <input
                    type="checkbox"
                    checked={stampBatchQr}
                    onChange={(e) => setStampBatchQr(e.target.checked)}
                  />
                  <div>
                    <strong>
                      <QrCode size={13} /> Stamp Vector Verification QR Code (Phase 10)
                    </strong>
                    <span>
                      Embeds a crisp ISO/IEC 18004 verification QR in the bottom-right corner encoding
                      Country, Doc #, Entity Code &amp; Total.
                    </span>
                  </div>
                </label>

                <div className="ledger-check-card column">
                  <label className="ledger-check-row-top">
                    <input
                      type="checkbox"
                      checked={signBatchX509}
                      onChange={(e) => setSignBatchX509(e.target.checked)}
                    />
                    <strong>
                      <ShieldCheck size={13} /> Cryptographically Sign Each PDF (X.509 / PKCS#7)
                    </strong>
                  </label>
                  {signBatchX509 && (
                    <div className="ledger-cert-picker-row">
                      {localCerts.length > 0 ? (
                        <select
                          className="ledger-select-sm"
                          value={selectedCertId}
                          onChange={(e) => setSelectedCertId(e.target.value)}
                        >
                          {localCerts.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.commonName} ({c.fingerprintSha256.slice(0, 11)}…)
                            </option>
                          ))}
                        </select>
                      ) : (
                        <button
                          type="button"
                          className="btn-accent-sm"
                          onClick={async () => {
                            const cert = await generateLocalSigningCertificate({
                              commonName: companyHeader.trim() || activeWs.name,
                              organization: activeWs.name,
                              email: 'finance@localpdf.local',
                              country: activeWs.schema.countryCode.slice(0, 2),
                            });
                            const next = [cert, ...localCerts];
                            await saveLocalCertificatesAsync(next);
                            setLocalCerts(next);
                            setSelectedCertId(cert.id);
                            onToast(`Generated local RSA-2048 X.509 cert for "${cert.commonName}"!`);
                          }}
                        >
                          <ShieldCheck size={13} /> Create Local RSA-2048 Signing Cert
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <label className="ledger-check-card">
                  <input
                    type="checkbox"
                    checked={encryptBatchPdfs}
                    onChange={(e) => setEncryptBatchPdfs(e.target.checked)}
                  />
                  <div>
                    <strong>
                      <Lock size={13} /> {t.lgAutoEncryptEachPdf} <code>pdf_password</code>
                    </strong>
                    <span>
                      Uses ISO 128-bit RC4 encryption (Phase 8 engine) whenever an entity has a password set in{' '}
                      <code>entities.csv</code> (ideal for confidential employee pay stubs).
                    </span>
                  </div>
                </label>
              </div>

              <button
                className="btn-primary-md"
                onClick={() => void handleRunBatchMailMerge()}
                disabled={!!busyMessage || activeWs.records.length === 0}
              >
                <Download size={15} /> Generate, Link & Download .ZIP
              </button>
            </div>

            {/* Section B: Bulk Multi-Page Payroll / Statement Splitter */}
            <div className="ledger-auto-card">
              <div className="ledger-auto-head">
                <Scissors size={18} />
                <div>
                  <h3>{t.lgBulkMultiPagePayroll}</h3>
                  <p>
                    Drop a 100-page combined payroll or billing PDF exported from external software. pullMyDesk
                    matches every page to an entity by ID / Tax No / Name, splits it into individual PDFs, optionally
                    encrypts each file, and logs every row into <code>ledger.csv</code>.
                  </p>
                </div>
              </div>

              <div className="ledger-split-controls">
                <button
                  className="btn-accent-sm"
                  onClick={() => bulkSplitPdfInputRef.current?.click()}
                  disabled={!!busyMessage}
                >
                  <FileUp size={14} /> {bulkPdfName ? `Loaded: ${bulkPdfName}` : 'Select Multi-Page PDF to Analyze'}
                </button>

                <label className="ledger-inline-field">
                  <span>Period:</span>
                  <input
                    type="text"
                    value={bulkPeriodLabel}
                    onChange={(e) => setBulkPeriodLabel(e.target.value)}
                    placeholder="2026-12"
                  />
                </label>

                <label className="ledger-inline-check">
                  <input
                    type="checkbox"
                    checked={encryptSplitPdfs}
                    onChange={(e) => setEncryptSplitPdfs(e.target.checked)}
                  />
                  <span>
                    <Lock size={12} /> {t.lgEncryptW} <code>pdf_password</code>
                  </span>
                </label>
              </div>

              {bulkMatches.length > 0 && (
                <>
                  <div className="ledger-split-table-wrap">
                    <table className="ledger-table compact">
                      <thead>
                        <tr>
                          <th>{t.lgPage}</th>
                          <th>{t.lgAssignedEntity}</th>
                          <th>{t.lgDetectionReason}</th>
                          <th>{t.lgPageTextPreview}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkMatches.map((m, idx) => (
                          <tr key={m.pageIndex}>
                            <td>
                              <strong>p.{m.pageNumber}</strong>
                            </td>
                            <td>
                              <select
                                className={`ledger-cell-select ${!m.matchedEntityId ? 'unmatched' : ''}`}
                                value={m.matchedEntityId}
                                onChange={(e) => {
                                  const nextId = e.target.value;
                                  const ent = entityMap.get(nextId);
                                  setBulkMatches((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? {
                                            ...item,
                                            matchedEntityId: nextId,
                                            matchedEntityName:
                                              ent?.[activeWs.schema.entityPrimaryNameKey] || 'Unmatched',
                                            reason: nextId ? 'Manual assignment' : 'Unmatched',
                                          }
                                        : item
                                    )
                                  );
                                }}
                              >
                                <option value="">{t.lgKeepUnmatched}</option>
                                {activeWs.entities.map((ent) => (
                                  <option key={ent.id} value={ent.id}>
                                    {ent[activeWs.schema.entityPrimaryNameKey] || ent.entity_code}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="ledger-muted-cell">{m.reason}</td>
                            <td className="ledger-snippet-cell">{m.snippet || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <button
                    className="btn-primary-md"
                    onClick={() => void handleRunBulkSplit()}
                    disabled={!!busyMessage}
                  >
                    <Scissors size={15} /> Split into Individual PDFs, Log to Ledger & Download .ZIP
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* ==================== SUB-TAB 4: SCHEMA, COUNTRY RULES & FORMULAS ==================== */}
        {subTab === 'schema' && (
          <div className="ledger-tab-body ledger-schema-body">
            <div className="ledger-schema-top-bar">
              <div>
                <h3>{t.lgEditableCountryRulesFormulas}</h3>
                <p>
                  This workspace was cloned from <strong>{activeWs.schema.countryLabel}</strong>. Edit any column, tax
                  rate, or arithmetic formula below—every ledger row recalculates instantaneously offline.
                </p>
              </div>
              <div className="ledger-action-group">
                <button className="btn-secondary-sm" onClick={handleExportCountryPack}>
                  <Download size={14} /> Export .countrypack.json
                </button>
                <button
                  className="btn-secondary-sm"
                  onClick={() => importCountryPackRef.current?.click()}
                >
                  <Upload size={14} /> Import .countrypack.json
                </button>
              </div>
            </div>

            <div className="ledger-schema-meta-grid">
              <label className="ledger-field">
                <span>{t.lgWorkspaceName}</span>
                <input
                  type="text"
                  value={activeWs.name}
                  onChange={(e) => persistWorkspace({ ...activeWs, name: e.target.value })}
                />
              </label>
              <label className="ledger-field">
                <span>{t.lgCurrencyCode}</span>
                <input
                  type="text"
                  value={activeWs.schema.currency}
                  onChange={(e) => updateSchema((s) => ({ ...s, currency: e.target.value }))}
                />
              </label>
              <label className="ledger-field">
                <span>{t.lgCurrencySymbol}</span>
                <input
                  type="text"
                  value={activeWs.schema.currencySymbol}
                  onChange={(e) => updateSchema((s) => ({ ...s, currencySymbol: e.target.value }))}
                />
              </label>
              <label className="ledger-field">
                <span>{t.lgCsvDelimiterExcelRegional}</span>
                <select
                  value={activeWs.schema.csvDelimiter}
                  onChange={(e) =>
                    updateSchema((s) => ({ ...s, csvDelimiter: e.target.value as ',' | ';' }))
                  }
                >
                  <option value=";">{t.lgSemicolonEuTrDe}</option>
                  <option value=",">{t.lgCommaUsUkCa}</option>
                </select>
              </label>
              <label className="ledger-field">
                <span>{t.lgDateFormat}</span>
                <select
                  value={activeWs.schema.dateFormat}
                  onChange={(e) =>
                    updateSchema((s) => ({
                      ...s,
                      dateFormat: e.target.value as LedgerWorkspaceSchema['dateFormat'],
                    }))
                  }
                >
                  <option value="YYYY-MM-DD">{t.lgYyyyMmDdIso}</option>
                  <option value="DD.MM.YYYY">{t.lgDdMmYyyyTr}</option>
                  <option value="MM/DD/YYYY">{t.lgMmDdYyyyUs}</option>
                  <option value="DD/MM/YYYY">{t.lgDdMmYyyyUk}</option>
                </select>
              </label>
            </div>

            {/* Ledger Columns & Formulas Editor */}
            <div className="ledger-schema-card">
              <h4>{t.lgLedgerColumnsLiveFormulas}</h4>
              <div className="ledger-schema-list">
                {activeWs.schema.ledgerColumns.map((col, idx) => (
                  <div key={col.key} className="ledger-schema-row">
                    <code className="ledger-col-key">{col.key}</code>
                    <input
                      type="text"
                      value={col.label}
                      onChange={(e) =>
                        updateSchema((s) => ({
                          ...s,
                          ledgerColumns: s.ledgerColumns.map((c, i) =>
                            i === idx ? { ...c, label: e.target.value } : c
                          ),
                        }))
                      }
                    />
                    <span className={`ledger-type-pill ${col.type}`}>{col.type}</span>
                    {col.type === 'formula' ? (
                      <input
                        className="ledger-formula-input"
                        type="text"
                        value={col.formula || ''}
                        placeholder={t.lgEGNetAmount}
                        onChange={(e) =>
                          updateSchema((s) => ({
                            ...s,
                            ledgerColumns: s.ledgerColumns.map((c, i) =>
                              i === idx ? { ...c, formula: e.target.value } : c
                            ),
                          }))
                        }
                      />
                    ) : col.type === 'select' ? (
                      <input
                        className="ledger-formula-input"
                        type="text"
                        value={(col.options || []).join(', ')}
                        placeholder={t.lgCommaSeparatedOptions}
                        onChange={(e) =>
                          updateSchema((s) => ({
                            ...s,
                            ledgerColumns: s.ledgerColumns.map((c, i) =>
                              i === idx
                                ? {
                                    ...c,
                                    options: e.target.value
                                      .split(',')
                                      .map((x) => x.trim())
                                      .filter(Boolean),
                                  }
                                : c
                            ),
                          }))
                        }
                      />
                    ) : (
                      <input
                        className="ledger-formula-input"
                        type="text"
                        value={col.defaultValue || ''}
                        placeholder={t.lgDefaultValue}
                        onChange={(e) =>
                          updateSchema((s) => ({
                            ...s,
                            ledgerColumns: s.ledgerColumns.map((c, i) =>
                              i === idx ? { ...c, defaultValue: e.target.value } : c
                            ),
                          }))
                        }
                      />
                    )}
                    <button
                      className="ledger-icon-btn danger"
                      title={t.lgRemoveColumn}
                      onClick={() =>
                        updateSchema((s) => ({
                          ...s,
                          ledgerColumns: s.ledgerColumns.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="ledger-add-col-bar">
                <input
                  type="text"
                  placeholder={t.lgNewLedgerColumnLabel}
                  value={newLedgerColLabel}
                  onChange={(e) => setNewLedgerColLabel(e.target.value)}
                />
                <select
                  value={newLedgerColType}
                  onChange={(e) => setNewLedgerColType(e.target.value as LedgerColType)}
                >
                  <option value="currency">{t.lgCurrency}</option>
                  <option value="formula">{t.lgFormulaX}</option>
                  <option value="number">{t.lgNumber}</option>
                  <option value="text">{t.lgText}</option>
                  <option value="date">{t.lgDate}</option>
                </select>
                {newLedgerColType === 'formula' && (
                  <input
                    type="text"
                    placeholder={t.lgFormulaEGNet}
                    value={newLedgerColFormula}
                    onChange={(e) => setNewLedgerColFormula(e.target.value)}
                  />
                )}
                <button className="btn-primary-sm" onClick={handleAddLedgerColumn}>
                  <Plus size={14} /> Add Column
                </button>
              </div>
            </div>

            {/* Entity Columns Editor */}
            <div className="ledger-schema-card">
              <h4>{t.lgEntityColumnsEntitiesCsv}</h4>
              <div className="ledger-schema-list">
                {activeWs.schema.entityColumns.map((col, idx) => (
                  <div key={col.key} className="ledger-schema-row">
                    <code className="ledger-col-key">{col.key}</code>
                    <input
                      type="text"
                      value={col.label}
                      onChange={(e) =>
                        updateSchema((s) => ({
                          ...s,
                          entityColumns: s.entityColumns.map((c, i) =>
                            i === idx ? { ...c, label: e.target.value } : c
                          ),
                        }))
                      }
                    />
                    <span className={`ledger-type-pill ${col.type}`}>{col.type}</span>
                    <span className="ledger-muted-cell">
                      {activeWs.schema.entityMatchKeys.includes(col.key)
                        ? 'Used for PDF auto-matching'
                        : ''}
                    </span>
                    <button
                      className="ledger-icon-btn danger"
                      title={t.lgRemoveEntityColumn}
                      disabled={col.key === activeWs.schema.entityPrimaryNameKey}
                      onClick={() =>
                        updateSchema((s) => ({
                          ...s,
                          entityColumns: s.entityColumns.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="ledger-add-col-bar">
                <input
                  type="text"
                  placeholder={t.lgNewEntityFieldE}
                  value={newEntityColLabel}
                  onChange={(e) => setNewEntityColLabel(e.target.value)}
                />
                <select
                  value={newEntityColType}
                  onChange={(e) => setNewEntityColType(e.target.value as LedgerColType)}
                >
                  <option value="text">{t.lgText}</option>
                  <option value="currency">{t.lgCurrency}</option>
                  <option value="date">{t.lgDate}</option>
                  <option value="password">{t.lgPassword}</option>
                </select>
                <button className="btn-primary-sm" onClick={handleAddEntityColumn}>
                  <Plus size={14} /> Add Field
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ==================== SPLIT-SCREEN VISUAL PDF-TO-ROW CLICK-TO-FILL MATCHER ==================== */}
      {showVisualMatcher && (
        <VisualPdfLedgerMatcher
          initialPdfBytes={activePdfBytes}
          initialPdfFileName={activePdfFileName}
          workspace={activeWs}
          onCommitRow={(newRow) =>
            persistWorkspace({ ...activeWs, records: [newRow, ...activeWs.records] })
          }
          onClose={() => setShowVisualMatcher(false)}
          onToast={onToast}
        />
      )}

      {/* ==================== NEW WORKSPACE / 1-CLICK COUNTRY STARTER PACK MODAL ==================== */}
      {showNewWsModal && (
        <div className="modal-backdrop" onClick={() => setShowNewWsModal(false)}>
          <div
            className="modal-dialog ledger-new-ws-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="modal-title-group">
                <FolderPlus size={18} />
                <h3>{t.lgNewCountryBookkeepingOr}</h3>
              </div>
              <button className="icon-btn" onClick={() => setShowNewWsModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="ledger-new-ws-body">
              <div className="ledger-domain-toggle">
                <button
                  className={`ledger-domain-choice ${newWsDomain === 'bookkeeping' ? 'active' : ''}`}
                  onClick={() => setNewWsDomain('bookkeeping')}
                >
                  <Briefcase size={16} />
                  <div>
                    <strong>{t.lgBookkeepingBills}</strong>
                    <span>{t.lgCustomersVendorsInvoicesReceipts}</span>
                  </div>
                </button>
                <button
                  className={`ledger-domain-choice ${newWsDomain === 'payroll' ? 'active' : ''}`}
                  onClick={() => setNewWsDomain('payroll')}
                >
                  <Users size={16} />
                  <div>
                    <strong>{t.lgPersonnelPayrollHr}</strong>
                    <span>{t.lgEmployeesMonthlyPayStubs}</span>
                  </div>
                </button>
              </div>

              <div className="ledger-section-label">{t.lg1ClickCountryStarter}</div>
              <div className="country-pack-grid">
                {COUNTRY_STARTER_LIST.map((pack) => (
                  <button
                    key={pack.code}
                    className={`country-pack-card ${newWsCountry === pack.code ? 'active' : ''}`}
                    onClick={() => setNewWsCountry(pack.code)}
                  >
                    <div className="country-pack-top">
                      <span className="country-pack-flag">{pack.flag}</span>
                      <strong>{pack.name}</strong>
                      <span className="country-pack-curr">{pack.currency}</span>
                    </div>
                    <span className="country-pack-hint">{pack.csvHint}</span>
                    <p className="country-pack-desc">
                      {newWsDomain === 'bookkeeping' ? pack.bookkeepingSummary : pack.payrollSummary}
                    </p>
                  </button>
                ))}
              </div>

              <label className="ledger-field">
                <span>{t.lgWorkspaceNameOptional}</span>
                <input
                  type="text"
                  value={newWsName}
                  onChange={(e) => setNewWsName(e.target.value)}
                  placeholder={`e.g. 2026 ${
                    COUNTRY_STARTER_LIST.find((c) => c.code === newWsCountry)?.name || ''
                  } ${newWsDomain === 'payroll' ? 'Payroll' : 'Bookkeeping'}`}
                />
              </label>
            </div>

            <div className="modal-footer">
              <button className="btn-secondary-sm" onClick={() => setShowNewWsModal(false)}>
                Cancel
              </button>
              <button className="btn-primary-sm" onClick={() => void handleCreateWorkspace()}>
                <Plus size={14} /> Create Workspace
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
