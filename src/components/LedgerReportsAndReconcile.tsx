import React, { useMemo, useRef, useState } from 'react';
import { useUiPreferences } from '../i18n/I18nContext';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  QrCode,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { LedgerRow, LedgerWorkspaceDoc } from '../services/ledgerPresets';
import {
  applyBankReconciliationToRecords,
  computeLedgerAnalyticsReport,
  exportAgingReportCsvBytes,
  exportTaxReturnReportCsvBytes,
  generateEntityStatementPdf,
  generateSampleBankStatementCsvForWorkspace,
  matchBankTransactionsToLedger,
  parseBankStatementCsv,
  type BankReconciliationMatch,
} from '../services/ledgerIntelligenceEngine';
import { parseNumericCell, recomputeLedgerRow } from '../services/ledgerEngine';

function triggerDownload(bytes: Uint8Array, fileName: string, mime: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

/* ============================================================================
 * SUB-TAB A: TAX / PAYROLL REPORTS, CASHFLOW, AGING & STATEMENT OF ACCOUNT PDF
 * ========================================================================== */
interface LedgerReportsTabProps {
  workspace: LedgerWorkspaceDoc;
  companyHeader: string;
  onMarkRowPaid: (rowId: string) => void;
  onOpenPdfInViewer: (bytes: Uint8Array, fileName: string) => void;
  onToast: (msg: string) => void;
}

export const LedgerReportsAndStatementsTab: React.FC<LedgerReportsTabProps> = ({
  workspace,
  companyHeader,
  onMarkRowPaid,
  onOpenPdfInViewer,
  onToast,
}) => {
  const { t } = useUiPreferences();
  const isPayroll = workspace.schema.domain === 'payroll';
  const sym = workspace.schema.currencySymbol;

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const r of workspace.records) {
      const y = (r.period || r.doc_date || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort().reverse();
  }, [workspace.records]);

  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [stmtEntityId, setStmtEntityId] = useState<string>(() => workspace.entities[0]?.id || '');
  const [stmtFrom, setStmtFrom] = useState<string>('');
  const [stmtTo, setStmtTo] = useState<string>('');
  const [stmtQr, setStmtQr] = useState<boolean>(true);
  const [stmtBusy, setStmtBusy] = useState<boolean>(false);

  const effectiveEntityId = useMemo(() => {
    if (workspace.entities.some((e) => e.id === stmtEntityId)) return stmtEntityId;
    return workspace.entities[0]?.id || '';
  }, [workspace.entities, stmtEntityId]);

  const report = useMemo(
    () => computeLedgerAnalyticsReport(workspace, { yearFilter }),
    [workspace, yearFilter]
  );

  const fmt = (n: number) =>
    `${sym}${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const selectedEntityRollup = report.entityRollups.find((e) => e.entityId === effectiveEntityId);

  const handleGenerateStatement = async (action: 'download' | 'viewer') => {
    if (!effectiveEntityId) {
      onToast('Select an entity first.');
      return;
    }
    setStmtBusy(true);
    try {
      const res = await generateEntityStatementPdf(workspace, effectiveEntityId, {
        companyHeader: companyHeader.trim() || workspace.name,
        fromDateIso: stmtFrom,
        toDateIso: stmtTo,
        includeQrStamp: stmtQr,
      });
      if (action === 'viewer') {
        onOpenPdfInViewer(res.pdfBytes, res.fileName);
      } else {
        triggerDownload(res.pdfBytes, res.fileName, 'application/pdf');
        onToast(`Downloaded "${res.fileName}" (${res.rowCount} transaction(s)).`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Statement PDF generation failed.');
    } finally {
      setStmtBusy(false);
    }
  };

  // Monthly SVG chart scaling
  const chartMax = Math.max(
    1,
    ...report.monthlySeries.map((m) =>
      isPayroll ? Math.max(m.grossPayroll, m.netPayroll) : Math.max(m.incomeTotal, m.expenseTotal)
    )
  );

  return (
    <div className="ledger-tab-body ledger-reports-body">
      {/* Top Toolbar */}
      <div className="ledger-action-bar">
        <div className="ledger-action-group">
          <strong className="ledger-reports-heading">
            <BarChart3 size={16} />
            {isPayroll ? 'Payroll Summary, Tax & Employee Statements' : 'Tax Return, Overdue Aging & Account Statements'}
          </strong>
          <select
            className="ledger-select-sm"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
          >
            <option value="ALL">All Years ({workspace.records.length} rows)</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                Fiscal Year {y}
              </option>
            ))}
          </select>
        </div>

        <div className="ledger-action-group">
          <button
            className="btn-secondary-sm"
            onClick={() => {
              const bytes = exportTaxReturnReportCsvBytes(workspace, report);
              triggerDownload(
                bytes,
                `tax-summary-${workspace.schema.countryCode.toLowerCase()}-${yearFilter}.csv`,
                'text/csv;charset=utf-8'
              );
              onToast('Downloaded Quarterly Tax / Payroll Summary CSV.');
            }}
          >
            <FileSpreadsheet size={13} /> Export Tax Return CSV
          </button>
          <button
            className="btn-secondary-sm"
            onClick={() => {
              const bytes = exportAgingReportCsvBytes(workspace, report);
              triggerDownload(
                bytes,
                `overdue-aging-${workspace.schema.countryCode.toLowerCase()}.csv`,
                'text/csv;charset=utf-8'
              );
              onToast('Downloaded Overdue Aging Schedule CSV.');
            }}
          >
            <Download size={13} /> Export Aging CSV
          </button>
        </div>
      </div>

      {/* Executive Summary Strip */}
      <div className="ledger-report-kpi-row">
        {isPayroll ? (
          <>
            <div className="ledger-report-kpi">
              <span>{t.lgTotalGrossWages}</span>
              <strong>{fmt(report.totalGrossPayroll)}</strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgIncomeTaxWithheld}</span>
              <strong className="warn">{fmt(report.totalOutputTax)}</strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgTotalNetDisbursed}</span>
              <strong className="pos">{fmt(report.totalNetPayroll)}</strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgPendingUnpaidSlips}</span>
              <strong className={report.totalOpenPayables > 0 ? 'warn' : ''}>
                {fmt(report.totalOpenPayables)}
              </strong>
            </div>
          </>
        ) : (
          <>
            <div className="ledger-report-kpi">
              <span>{t.lgNetCashflowIncomeExpense}</span>
              <strong className={report.netCashflow >= 0 ? 'pos' : 'neg'}>
                {fmt(report.netCashflow)}
              </strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgOutputTaxSales}</span>
              <strong>{fmt(report.totalOutputTax)}</strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgInputTaxPurchases}</span>
              <strong>{fmt(report.totalInputTax)}</strong>
            </div>
            <div className="ledger-report-kpi highlight">
              <span>
                {report.netTaxPayable >= 0 ? 'Net Tax Payable' : 'Net Tax Credit / Refund'}
              </span>
              <strong className={report.netTaxPayable >= 0 ? 'warn' : 'pos'}>
                {fmt(Math.abs(report.netTaxPayable))}
              </strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgOpenReceivables}</span>
              <strong className="pos">{fmt(report.totalOpenReceivables)}</strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgTotalOverdue}</span>
              <strong className={report.totalOverdueAmount > 0 ? 'neg' : ''}>
                {fmt(report.totalOverdueAmount)}
              </strong>
            </div>
          </>
        )}
      </div>

      {/* Grid Row 1: Monthly Chart + Per-Entity Statement of Account Generator */}
      <div className="ledger-reports-two-col">
        {/* Monthly Bar Chart */}
        <div className="ledger-auto-card">
          <div className="ledger-card-subhead">
            <h4>{isPayroll ? 'Monthly Payroll Trend (Gross vs Net)' : 'Monthly Cashflow (Income vs Expense)'}</h4>
            <div className="ledger-chart-legend">
              <span className="legend-dot primary">{isPayroll ? 'Gross' : 'Income'}</span>
              <span className="legend-dot secondary">{isPayroll ? 'Net Pay' : 'Expense'}</span>
            </div>
          </div>

          {report.monthlySeries.length === 0 ? (
            <div className="ledger-muted-cell">{t.lgNoLedgerRowsIn}</div>
          ) : (
            <div className="ledger-chart-wrap">
              <svg
                viewBox={`0 0 ${Math.max(360, report.monthlySeries.length * 64 + 36)} 175`}
                className="ledger-bar-svg"
              >
                {[0.25, 0.5, 0.75, 1].map((frac) => (
                  <line
                    key={frac}
                    x1={16}
                    x2={Math.max(350, report.monthlySeries.length * 64 + 24)}
                    y1={140 - frac * 118}
                    y2={140 - frac * 118}
                    stroke="var(--border-subtle)"
                    strokeDasharray="3 3"
                  />
                ))}
                {report.monthlySeries.map((m, idx) => {
                  const xBase = 24 + idx * 64;
                  const valA = isPayroll ? m.grossPayroll : m.incomeTotal;
                  const valB = isPayroll ? m.netPayroll : m.expenseTotal;
                  const hA = Math.max(2, (valA / chartMax) * 116);
                  const hB = Math.max(2, (valB / chartMax) * 116);
                  return (
                    <g key={m.month}>
                      <rect
                        x={xBase}
                        y={140 - hA}
                        width={20}
                        height={hA}
                        rx={3}
                        fill={isPayroll ? 'var(--sky-solid)' : 'var(--mint-solid)'}
                      >
                        <title>{`${m.month} ${isPayroll ? 'Gross' : 'Income'}: ${fmt(valA)}`}</title>
                      </rect>
                      <rect
                        x={xBase + 23}
                        y={140 - hB}
                        width={20}
                        height={hB}
                        rx={3}
                        fill={isPayroll ? 'var(--mint-solid)' : 'var(--amber-solid)'}
                      >
                        <title>{`${m.month} ${isPayroll ? 'Net' : 'Expense'}: ${fmt(valB)}`}</title>
                      </rect>
                      <text
                        x={xBase + 21}
                        y={158}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--text-secondary)"
                      >
                        {m.month.slice(2)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Per-Entity Statement of Account (Cari Ekstre) PDF Studio */}
        <div className="ledger-auto-card">
          <div className="ledger-card-subhead">
            <h4>
              <FileText size={15} style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--mint-fg)' }} />
              {isPayroll
                ? 'Employee Annual Earnings Statement PDF'
                : 'Statement of Account (Cari Ekstre) PDF'}
            </h4>
          </div>

          <label className="ledger-field">
            <span>Select {isPayroll ? 'Employee' : 'Customer / Vendor'}</span>
            <select
              value={effectiveEntityId}
              onChange={(e) => setStmtEntityId(e.target.value)}
            >
              {workspace.entities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.entity_code ? `[${ent.entity_code}] ` : ''}
                  {ent[workspace.schema.entityPrimaryNameKey] || 'Unnamed'}
                </option>
              ))}
            </select>
          </label>

          {selectedEntityRollup && (
            <div className="ledger-stmt-mini-stats">
              <div>
                <span>{t.lgRecords}</span>
                <strong>{selectedEntityRollup.recordCount}</strong>
              </div>
              <div>
                <span>{t.lgTotalBilled}</span>
                <strong>{fmt(selectedEntityRollup.totalBilled)}</strong>
              </div>
              <div>
                <span>{t.lgOpenBal}</span>
                <strong>{fmt(selectedEntityRollup.openBalance)}</strong>
              </div>
              <div>
                <span>{t.lgOverdue}</span>
                <strong className={selectedEntityRollup.overdueBalance > 0 ? 'neg' : ''}>
                  {fmt(selectedEntityRollup.overdueBalance)}
                </strong>
              </div>
            </div>
          )}

          <div className="ledger-stmt-dates">
            <label className="ledger-field">
              <span>{t.lgFromDateOpt}</span>
              <input type="date" value={stmtFrom} onChange={(e) => setStmtFrom(e.target.value)} />
            </label>
            <label className="ledger-field">
              <span>{t.lgToDateOpt}</span>
              <input type="date" value={stmtTo} onChange={(e) => setStmtTo(e.target.value)} />
            </label>
          </div>

          <label className="ledger-inline-check">
            <input
              type="checkbox"
              checked={stmtQr}
              onChange={(e) => setStmtQr(e.target.checked)}
            />
            <QrCode size={13} />
            <span>{t.lgStampVectorVerificationQr}</span>
          </label>

          <div className="ledger-action-group">
            <button
              className="btn-primary-sm"
              disabled={!effectiveEntityId || stmtBusy}
              onClick={() => void handleGenerateStatement('download')}
            >
              <Download size={14} /> {stmtBusy ? 'Generating…' : 'Download Statement PDF'}
            </button>
            <button
              className="btn-accent-sm"
              disabled={!effectiveEntityId || stmtBusy}
              onClick={() => void handleGenerateStatement('viewer')}
            >
              <FileText size={14} /> Open in Viewer
            </button>
          </div>
        </div>
      </div>

      {/* Grid Row 2: Quarterly Tax Return Table + Overdue Aging Schedule */}
      <div className="ledger-reports-two-col">
        <div className="ledger-auto-card">
          <h4>
            {isPayroll
              ? 'Quarterly Payroll Filing Summary'
              : `Quarterly Tax Return Summary (${workspace.schema.countryCode})`}
          </h4>
          <div className="ledger-mini-table-wrap">
            <table className="ledger-table compact">
              <thead>
                <tr>
                  <th>{t.lgQuarter}</th>
                  <th>{t.lgRows}</th>
                  {isPayroll ? (
                    <>
                      <th>{t.lgGross}</th>
                      <th>{t.lgTaxWithheld}</th>
                      <th>{t.lgNetPaid}</th>
                    </>
                  ) : (
                    <>
                      <th>{t.lgSalesBase}</th>
                      <th>{t.lgOutputTax}</th>
                      <th>{t.lgInputTax}</th>
                      <th>{t.lgNetTaxDue}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {report.quarterlyReturns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="ledger-muted-cell" style={{ padding: 14 }}>
                      No quarterly data yet.
                    </td>
                  </tr>
                ) : (
                  report.quarterlyReturns.map((q) => (
                    <tr key={q.quarter}>
                      <td><strong>{q.quarter}</strong></td>
                      <td>{q.recordCount}</td>
                      {isPayroll ? (
                        <>
                          <td>{fmt(q.grossPayroll)}</td>
                          <td>{fmt(q.payrollTaxWithheld)}</td>
                          <td className="ledger-formula-cell">{fmt(q.netPayroll)}</td>
                        </>
                      ) : (
                        <>
                          <td>{fmt(q.taxableSalesBase)}</td>
                          <td>{fmt(q.outputTax)}</td>
                          <td>{fmt(q.inputTax)}</td>
                          <td className="ledger-formula-cell total-col">
                            {q.netTaxPayable >= 0 ? fmt(q.netTaxPayable) : `(${fmt(Math.abs(q.netTaxPayable))})`}
                          </td>
                        </>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Overdue Aging Schedule */}
        <div className="ledger-auto-card">
          <h4>
            <AlertTriangle size={14} style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--amber-fg)' }} />
            Open &amp; Overdue Aging Schedule (as of {report.referenceDateIso})
          </h4>
          <div className="ledger-aging-grid">
            {report.agingBuckets.map((b) => (
              <div
                key={b.id}
                className={`ledger-aging-pill ${b.id === '90+' && b.totalCount > 0 ? 'critical' : b.id !== 'current' && b.totalCount > 0 ? 'warn' : ''}`}
              >
                <span>{b.label}</span>
                <strong>{fmt(b.totalAmount)}</strong>
                <small>{b.totalCount} open</small>
              </div>
            ))}
          </div>

          {report.overdueItems.length > 0 && (
            <div className="ledger-mini-table-wrap">
              <table className="ledger-table compact">
                <thead>
                  <tr>
                    <th>{t.lgEntity}</th>
                    <th>{t.lgDoc}</th>
                    <th>{t.lgDueDate}</th>
                    <th>{t.lgOverdue}</th>
                    <th>{t.lgAmount}</th>
                    <th>{t.lgAction}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.overdueItems.slice(0, 8).map((item) => (
                    <tr key={item.rowId}>
                      <td>{item.entityName}</td>
                      <td><strong>{item.docNo}</strong></td>
                      <td>{item.dueDate}</td>
                      <td style={{ color: item.daysOverdue > 60 ? 'var(--rose-fg)' : 'var(--amber-fg)', fontWeight: 700 }}>
                        {item.daysOverdue}d
                      </td>
                      <td>{fmt(item.amount)}</td>
                      <td>
                        <button
                          className="btn-accent-sm"
                          style={{ padding: '3px 8px', fontSize: 11 }}
                          onClick={() => onMarkRowPaid(item.rowId)}
                        >
                          <CheckCircle2 size={11} /> {t.lgPaid}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Per-Entity Account Balances Rollup Table */}
      <div className="ledger-auto-card">
        <h4>{t.lgEntityAccountBalancesRollup}</h4>
        <div className="ledger-mini-table-wrap">
          <table className="ledger-table compact">
            <thead>
              <tr>
                <th>{t.lgCode}</th>
                <th>{t.lgName}</th>
                <th>{t.lgRoleDept}</th>
                <th>{t.lgRowsPdfs}</th>
                <th>{t.lgTotalBilledNet}</th>
                <th>{t.lgSettled}</th>
                <th>{t.lgOpenBalance}</th>
                <th>{t.lgOverdue}</th>
              </tr>
            </thead>
            <tbody>
              {report.entityRollups.map((er) => (
                <tr
                  key={er.entityId}
                  className={er.entityId === effectiveEntityId ? 'selected' : ''}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setStmtEntityId(er.entityId)}
                >
                  <td><code>{er.entityCode || '—'}</code></td>
                  <td><strong>{er.entityName}</strong></td>
                  <td className="ledger-muted-cell">{er.role}</td>
                  <td>{er.recordCount} ({er.linkedPdfCount})</td>
                  <td>{fmt(er.totalBilled)}</td>
                  <td style={{ color: 'var(--mint-fg)' }}>{fmt(er.totalPaid)}</td>
                  <td><strong>{fmt(er.openBalance)}</strong></td>
                  <td style={{ color: er.overdueBalance > 0 ? 'var(--rose-fg)' : 'var(--text-muted)' }}>
                    {fmt(er.overdueBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * SUB-TAB B: BANK STATEMENT CSV AUTO-RECONCILIATION WORKBENCH
 * ========================================================================== */
interface LedgerBankReconcileTabProps {
  workspace: LedgerWorkspaceDoc;
  onApplyReconciledRecords: (updatedRecords: LedgerRow[], count: number) => void;
  onToast: (msg: string) => void;
}

export const LedgerBankReconcileTab: React.FC<LedgerBankReconcileTabProps> = ({
  workspace,
  onApplyReconciledRecords,
  onToast,
}) => {
  const { t } = useUiPreferences();
  const sym = workspace.schema.currencySymbol;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [bankFileName, setBankFileName] = useState<string>('');
  const [matches, setMatches] = useState<BankReconciliationMatch[]>([]);

  const entityMap = useMemo(
    () => new Map(workspace.entities.map((e) => [e.id, e])),
    [workspace.entities]
  );

  const openRows = useMemo(
    () =>
      workspace.records
        .map((r) => recomputeLedgerRow(r, workspace.schema.ledgerColumns))
        .filter((r) => {
          const s = (r.status || '').toLowerCase();
          return s !== 'paid' && s !== 'signed' && s !== 'settled' && s !== 'draft';
        }),
    [workspace.records, workspace.schema.ledgerColumns]
  );

  const fmt = (n: number) =>
    `${sym}${Math.abs(n).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const runCsvIngestion = (csvText: string, sourceLabel: string) => {
    const txs = parseBankStatementCsv(csvText);
    if (txs.length === 0) {
      onToast('No bank transactions detected in CSV. Check Date / Amount (or Debit/Credit) headers.');
      return;
    }
    const matched = matchBankTransactionsToLedger(txs, workspace);
    setBankFileName(sourceLabel);
    setMatches(matched);
    const highCount = matched.filter((m) => m.status === 'high').length;
    onToast(`Parsed ${txs.length} bank transaction(s): ${highCount} high-confidence auto-match(es).`);
  };

  const handleLoadDemoBankCsv = () => {
    const sample = generateSampleBankStatementCsvForWorkspace(workspace);
    runCsvIngestion(sample, 'Demo-Bank-Statement.csv');
  };

  const selectedMatches = matches.filter((m) => m.selectedForReconcile && m.matchedRowId);
  const selectedTotal = selectedMatches.reduce((acc, m) => acc + Math.abs(m.bankTx.amount), 0);

  const handleApplyReconciliation = () => {
    if (selectedMatches.length === 0) {
      onToast('Select at least one matched bank transaction to reconcile.');
      return;
    }
    const { updatedRecords, reconciledCount } = applyBankReconciliationToRecords(
      workspace.records,
      matches
    );
    onApplyReconciledRecords(updatedRecords, reconciledCount);
    // Remove reconciled items from active queue
    const doneRowIds = new Set(selectedMatches.map((m) => m.matchedRowId));
    setMatches((prev) => prev.filter((m) => !doneRowIds.has(m.matchedRowId)));
    onToast(`Reconciled ${reconciledCount} bank payment(s) and marked ledger row(s) Paid!`);
  };

  return (
    <div className="ledger-tab-body">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) runCsvIngestion(await f.text(), f.name);
          e.target.value = '';
        }}
      />

      <div className="ledger-action-bar">
        <div className="ledger-action-group">
          <button
            className="btn-primary-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> Upload Bank Statement .CSV
          </button>
          <button
            className="btn-accent-sm"
            onClick={handleLoadDemoBankCsv}
            title={t.lgGenerateASampleBank}
          >
            <Sparkles size={14} /> Load Demo Bank CSV
          </button>
          {bankFileName && (
            <span className="ledger-muted-cell">
              Active file: <strong>{bankFileName}</strong>
            </span>
          )}
        </div>

        <button
          className="btn-primary-sm"
          disabled={selectedMatches.length === 0}
          onClick={handleApplyReconciliation}
        >
          <CheckCircle2 size={14} /> Reconcile {selectedMatches.length} Matched → Mark Paid ({fmt(selectedTotal)})
        </button>
      </div>

      {matches.length === 0 ? (
        <div className="ledger-auto-card" style={{ marginTop: 8 }}>
          <div className="ledger-auto-head">
            <Landmark size={20} />
            <div>
              <h3>{t.lgOfflineBankStatementCsv}</h3>
              <p>
                Upload a bank CSV export (supports international comma/semicolon exports from Sparkasse, N26,
                Garanti, İş Bankası, Wise, Revolut, Chase, Mercury, Xero/CAMT — single signed{' '}
                <code>{t.lgAmount}</code> {t.lgOrSplit} <code>{t.lgDebitCredit}</code> columns). pullMyDesk scores every
                transaction against your <strong>{openRows.length} open ledger row(s)</strong> by exact amount,
                direction, Invoice/Doc #, IBAN, entity name, and date proximity, then flips confirmed rows to{' '}
                <strong>{t.lgPaid}</strong> in one click.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="ledger-report-kpi-row">
            <div className="ledger-report-kpi">
              <span>{t.lgBankTransactions}</span>
              <strong>{matches.length}</strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgHighConfidence75}</span>
              <strong className="pos">{matches.filter((m) => m.status === 'high').length}</strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgNeedsReview5074}</span>
              <strong className="warn">{matches.filter((m) => m.status === 'medium').length}</strong>
            </div>
            <div className="ledger-report-kpi">
              <span>{t.lgUnmatched}</span>
              <strong>{matches.filter((m) => m.status === 'unmatched').length}</strong>
            </div>
          </div>

          <div className="ledger-table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th className="col-check">{t.lgApply}</th>
                  <th style={{ minWidth: 96 }}>{t.lgBankDate}</th>
                  <th style={{ minWidth: 230 }}>{t.lgCounterpartyAmpMemo}</th>
                  <th style={{ minWidth: 115 }}>{t.lgBankAmount}</th>
                  <th style={{ minWidth: 260 }}>{t.lgMatchedOpenLedgerRow}</th>
                  <th style={{ minWidth: 105 }}>{t.lgConfidence}</th>
                  <th style={{ minWidth: 210 }}>{t.lgMatchSignals}</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((m, idx) => (
                  <tr key={m.bankTx.id} className={m.selectedForReconcile ? 'selected' : ''}>
                    <td className="col-check">
                      <input
                        type="checkbox"
                        disabled={!m.matchedRowId}
                        checked={m.selectedForReconcile}
                        onChange={(e) =>
                          setMatches((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, selectedForReconcile: e.target.checked } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td>{m.bankTx.date || '—'}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{m.bankTx.counterparty || '—'}</div>
                      <div className="ledger-muted-cell">{m.bankTx.description}</div>
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: m.bankTx.amount >= 0 ? '#34d399' : '#fbbf24',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {m.bankTx.amount >= 0 ? '+' : '−'}
                      {fmt(m.bankTx.amount)}
                    </td>
                    <td>
                      <select
                        className={`ledger-cell-select ${!m.matchedRowId ? 'unmatched' : ''}`}
                        value={m.matchedRowId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          const targetRow = openRows.find((r) => r.id === nextId);
                          const ent = targetRow ? entityMap.get(targetRow.entity_id || '') : undefined;
                          setMatches((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    matchedRowId: nextId,
                                    matchedDocNo: targetRow?.doc_no || targetRow?.period || '',
                                    matchedEntityName:
                                      ent?.[workspace.schema.entityPrimaryNameKey] || '',
                                    matchedRowAmount: targetRow
                                      ? parseNumericCell(targetRow[workspace.schema.ledgerTotalKey])
                                      : 0,
                                    confidence: nextId ? 100 : 0,
                                    status: nextId ? 'high' : 'unmatched',
                                    reasons: nextId ? ['Manual pairing'] : ['Unmatched'],
                                    selectedForReconcile: Boolean(nextId),
                                  }
                                : item
                            )
                          );
                        }}
                      >
                        <option value="">{t.lgLeaveUnmatched}</option>
                        {openRows.map((r) => {
                          const ent = entityMap.get(r.entity_id || '');
                          const nm = ent?.[workspace.schema.entityPrimaryNameKey] || 'Unassigned';
                          const amt = parseNumericCell(r[workspace.schema.ledgerTotalKey]);
                          return (
                            <option key={r.id} value={r.id}>
                              [{r.doc_no || r.period || r.id.slice(0, 6)}] {nm} · {fmt(amt)}
                            </option>
                          );
                        })}
                      </select>
                    </td>
                    <td>
                      <span className={`reconcile-conf-badge ${m.status}`}>
                        {m.status === 'high'
                          ? `High (${m.confidence}%)`
                          : m.status === 'medium'
                          ? `Review (${m.confidence}%)`
                          : 'Unmatched'}
                      </span>
                    </td>
                    <td className="ledger-muted-cell">{m.reasons.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
