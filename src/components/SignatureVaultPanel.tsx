import React, { useRef, useState } from 'react';
import {
  Award,
  CheckCheck,
  DownloadCloud,
  Fingerprint,
  KeyRound,
  Lock,
  LockOpen,
  Plus,
  SearchCheck,
  ShieldCheck,
  Stamp,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type {
  ForensicSignatureWatermarkInfo,
  SavedSignature,
  SignatureAntiCopyConfig,
  SignatureWatermarkPreset,
  VaultEncryptionStatus,
} from '../types/pdf';
import {
  exportEncryptedSignatureVault,
  importEncryptedSignatureVault,
} from '../services/signatureVault';
import {
  createPresetAntiCopyConfig,
  inspectSignatureImageForForensicWatermark,
} from '../services/signatureWatermarkEngine';
import {
  disableAllVaultsMasterPassphrase,
  enableAllVaultsMasterPassphrase,
  lockAllVaults,
  unlockAllVaultsWithPassphrase,
} from '../services/vaultSecurityManager';
import { useUiPreferences } from '../i18n/I18nContext';
import type { UiDictionary } from '../i18n/translations';

function localizeVaultError(err: unknown, t: UiDictionary, fallback: string): string {
  const msg = err instanceof Error ? err.message : '';
  switch (msg) {
    case 'Please choose a passphrase of at least 4 characters.':
      return t.sigVaultErrPassphraseMin4;
    case 'Invalid .pdfvault file format.':
      return t.sigVaultErrInvalidFormat;
    case 'Unrecognized vault backup header.':
      return t.sigVaultErrBadHeader;
    case 'Malformed vault payload.':
      return t.sigVaultErrMalformedPayload;
    case 'Decryption failed — incorrect passphrase or corrupted backup file.':
      return t.sigVaultErrDecryptFailed;
    case 'Master Vault Passphrase must be at least 6 characters.':
      return t.sigVaultErrPassphraseMin6;
    case 'Incorrect Master Vault Passphrase.':
      return t.sigVaultErrIncorrectPassphrase;
    default:
      return fallback;
  }
}

interface SignatureVaultPanelProps {
  isOpen: boolean;
  signatures: SavedSignature[];
  vaultStatus: VaultEncryptionStatus;
  antiCopyConfig: SignatureAntiCopyConfig;
  activeDocHash: string;
  unflattenedCount: number;
  activePageNumber: number;
  onChangeAntiCopyConfig: (next: SignatureAntiCopyConfig) => void;
  onCreateNew: () => void;
  onPlaceSignature: (sig: SavedSignature) => void;
  onDeleteSavedSignature: (id: string) => void;
  onImportSignatures: (imported: SavedSignature[]) => void;
  onVaultStateChanged: (nextSignatures: SavedSignature[], nextStatus: VaultEncryptionStatus) => void;
  onOpenGovSigningStudio: () => void;
  onFlattenAll: () => void;
  onCloseMobile: () => void;
}

export const SignatureVaultPanel: React.FC<SignatureVaultPanelProps> = ({
  isOpen,
  signatures,
  vaultStatus,
  antiCopyConfig,
  activeDocHash,
  unflattenedCount,
  activePageNumber,
  onChangeAntiCopyConfig,
  onCreateNew,
  onPlaceSignature,
  onDeleteSavedSignature,
  onImportSignatures,
  onVaultStateChanged,
  onOpenGovSigningStudio,
  onFlattenAll,
  onCloseMobile,
}) => {
  const { t, fmt } = useUiPreferences();
  const [syncMode, setSyncMode] = useState<'idle' | 'export' | 'import'>('idle');
  const [passphrase, setPassphrase] = useState<string>('');
  const [syncMsg, setSyncMsg] = useState<string>('');
  const [lockUiMode, setLockUiMode] = useState<'idle' | 'enable' | 'disable'>('idle');
  const [masterPwd, setMasterPwd] = useState<string>('');
  const [masterPwdConfirm, setMasterPwdConfirm] = useState<string>('');
  const [lockMsg, setLockMsg] = useState<string>('');
  const [lockBusy, setLockBusy] = useState<boolean>(false);
  const [forensicInspectResult, setForensicInspectResult] =
    useState<ForensicSignatureWatermarkInfo | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const forensicInspectInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleEncryptedExport = async () => {
    setSyncMsg('');
    try {
      const encryptedJson = await exportEncryptedSignatureVault(signatures, passphrase);
      const blob = new Blob([encryptedJson], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pullmydesk-signatures.pdfvault';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSyncMsg(t.sigVaultSyncExported);
      setPassphrase('');
      setSyncMode('idle');
    } catch (err) {
      setSyncMsg(localizeVaultError(err, t, t.sigVaultErrExportFailed));
    }
  };

  const handleEncryptedImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSyncMsg('');
    try {
      const raw = await file.text();
      const restored = await importEncryptedSignatureVault(raw, passphrase);
      onImportSignatures(restored);
      setSyncMsg(
        fmt(restored.length === 1 ? t.sigVaultSyncImportedOne : t.sigVaultSyncImportedMany, {
          count: restored.length,
        })
      );
      setPassphrase('');
      setSyncMode('idle');
    } catch (err) {
      setSyncMsg(localizeVaultError(err, t, t.sigVaultErrDecryptFailed));
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockMsg('');
    setLockBusy(true);
    try {
      const snap = await unlockAllVaultsWithPassphrase(masterPwd);
      setMasterPwd('');
      onVaultStateChanged(snap.signatures, snap.status);
    } catch (err) {
      setLockMsg(localizeVaultError(err, t, t.sigVaultErrIncorrectPassphrase));
    } finally {
      setLockBusy(false);
    }
  };

  const handleEnablePassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockMsg('');
    if (masterPwd.length < 6) {
      setLockMsg(t.sigVaultErrPassphraseMin6);
      return;
    }
    if (masterPwd !== masterPwdConfirm) {
      setLockMsg(t.sigVaultErrPassphraseMismatch);
      return;
    }
    setLockBusy(true);
    try {
      const snap = await enableAllVaultsMasterPassphrase(masterPwd);
      setMasterPwd('');
      setMasterPwdConfirm('');
      setLockUiMode('idle');
      setLockMsg(t.sigVaultMsgEnabledPassphrase);
      onVaultStateChanged(snap.signatures, snap.status);
    } catch (err) {
      setLockMsg(localizeVaultError(err, t, t.sigVaultErrEnableLock));
    } finally {
      setLockBusy(false);
    }
  };

  const handleDisablePassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockMsg('');
    setLockBusy(true);
    try {
      const snap = await disableAllVaultsMasterPassphrase(masterPwd);
      setMasterPwd('');
      setLockUiMode('idle');
      setLockMsg(t.sigVaultMsgSwitchedDeviceKey);
      onVaultStateChanged(snap.signatures, snap.status);
    } catch (err) {
      setLockMsg(localizeVaultError(err, t, t.sigVaultErrIncorrectCurrentPassphrase));
    } finally {
      setLockBusy(false);
    }
  };

  const handleLockNow = () => {
    const nextStatus = lockAllVaults();
    setLockMsg('');
    setLockUiMode('idle');
    onVaultStateChanged([], nextStatus);
  };

  return (
    <aside className="vault-sidebar">
      <div className="vault-header">
        <div className="vault-title-row">
          <ShieldCheck size={17} className="accent-icon" />
          <h3>{t.sigVaultTitle}</h3>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon show-mobile-only"
          onClick={onCloseMobile}
          title={t.sigVaultClosePanelTitle}
        >
          <X size={17} />
        </button>
      </div>

      {/* AES-256-GCM At-Rest Encryption Status Bar */}
      <div className={`vault-enc-status-strip ${vaultStatus.isLocked ? 'locked' : 'active'}`}>
        <div className="vault-enc-status-row">
          <span className="vault-enc-badge">
            {vaultStatus.isLocked ? <Lock size={12} /> : <ShieldCheck size={12} />}
            <strong>{fmt(t.sigVaultEncryptedAtRest, { cipher: vaultStatus.cipher })}</strong>
          </span>
          {vaultStatus.mode === 'passphrase-unlocked' && (
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={handleLockNow}
              title={t.sigVaultLockNowTitle}
            >
              <Lock size={12} /> {t.sigVaultLockBtn}
            </button>
          )}
        </div>
        <span className="vault-enc-sub">
          {vaultStatus.mode === 'device-key'
            ? t.sigVaultSubDeviceKey
            : vaultStatus.mode === 'passphrase-unlocked'
              ? t.sigVaultSubPassphraseUnlocked
              : t.sigVaultSubPassphraseLocked}
        </span>

        {!vaultStatus.isLocked && (
          <div className="vault-enc-actions">
            {vaultStatus.mode === 'device-key' ? (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => {
                  setLockMsg('');
                  setLockUiMode(lockUiMode === 'enable' ? 'idle' : 'enable');
                }}
              >
                <KeyRound size={12} /> {t.sigVaultSetPassphraseBtn}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => {
                  setLockMsg('');
                  setLockUiMode(lockUiMode === 'disable' ? 'idle' : 'disable');
                }}
              >
                <LockOpen size={12} /> {t.sigVaultSwitchDeviceKeyBtn}
              </button>
            )}
          </div>
        )}

        {lockUiMode === 'enable' && !vaultStatus.isLocked && (
          <form className="vault-crypto-form" onSubmit={handleEnablePassphrase}>
            <input
              type="password"
              value={masterPwd}
              onChange={(e) => setMasterPwd(e.target.value)}
              placeholder={t.sigVaultNewPassphrasePlaceholder}
              className="text-input"
            />
            <input
              type="password"
              value={masterPwdConfirm}
              onChange={(e) => setMasterPwdConfirm(e.target.value)}
              placeholder={t.sigVaultConfirmPassphrasePlaceholder}
              className="text-input"
            />
            <button
              type="submit"
              className="btn btn-primary btn-xs btn-block"
              disabled={lockBusy || masterPwd.length < 6}
            >
              {lockBusy ? t.sigVaultReencrypting : t.sigVaultEncryptWithPassphraseBtn}
            </button>
          </form>
        )}

        {lockUiMode === 'disable' && !vaultStatus.isLocked && (
          <form className="vault-crypto-form" onSubmit={handleDisablePassphrase}>
            <input
              type="password"
              value={masterPwd}
              onChange={(e) => setMasterPwd(e.target.value)}
              placeholder={t.sigVaultCurrentPassphrasePlaceholder}
              className="text-input"
            />
            <button
              type="submit"
              className="btn btn-secondary btn-xs btn-block"
              disabled={lockBusy || masterPwd.length < 4}
            >
              {lockBusy ? t.sigVaultUpdating : t.sigVaultConfirmDeviceKeyBtn}
            </button>
          </form>
        )}

        {lockMsg && <span className="vault-sync-status">{lockMsg}</span>}
      </div>

      {vaultStatus.isLocked ? (
        <form className="vault-locked-panel" onSubmit={handleUnlockVault}>
          <Lock size={26} className="accent-icon" />
          <strong>{t.sigVaultLockedTitle}</strong>
          <p>{t.sigVaultLockedDesc}</p>
          <input
            type="password"
            value={masterPwd}
            onChange={(e) => setMasterPwd(e.target.value)}
            placeholder={t.sigVaultUnlockPlaceholder}
            className="text-input"
            autoFocus
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm btn-block"
            disabled={lockBusy || !masterPwd}
          >
            <LockOpen size={14} /> {lockBusy ? t.sigVaultDecrypting : t.sigVaultUnlockBtn}
          </button>
        </form>
      ) : (
        <>
          <p className="vault-subtitle">{fmt(t.sigVaultSubtitle, { page: activePageNumber })}</p>

          <div className="vault-primary-stack">
            <button type="button" className="btn btn-primary btn-block" onClick={onCreateNew}>
              <Plus size={16} /> {t.sigVaultNewSigBtn}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={onOpenGovSigningStudio}
              title={t.sigVaultGovSignTitle}
            >
              <Award size={15} /> {t.sigVaultGovSignBtn}
            </button>
          </div>

          {/* Anti-Copy Handwritten Signature Watermark Shield */}
          <div className="vault-anticopy-card">
            <input
              ref={forensicInspectInputRef}
              type="file"
              accept="image/png,image/*"
              hidden
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const res = await inspectSignatureImageForForensicWatermark(file);
                  setForensicInspectResult(res);
                } catch {
                  setForensicInspectResult({ found: false, verifiedCrc: false });
                }
              }}
            />

            <div className="vault-anticopy-head">
              <label className="vault-anticopy-toggle">
                <input
                  type="checkbox"
                  checked={antiCopyConfig.enabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onChangeAntiCopyConfig(
                      checked
                        ? createPresetAntiCopyConfig(
                            antiCopyConfig.preset === 'none'
                              ? 'subtle-notary'
                              : antiCopyConfig.preset,
                            {
                              purposeNote: antiCopyConfig.purposeNote,
                              fuseIntoPageRasterOnFlatten:
                                antiCopyConfig.fuseIntoPageRasterOnFlatten,
                            }
                          )
                        : { ...antiCopyConfig, enabled: false }
                    );
                  }}
                />
                <Fingerprint size={13} className="accent-icon" />
                <strong>{t.sigVaultAntiCopyTitle}</strong>
              </label>
              <span className="cert-meta-chip">#{activeDocHash}</span>
            </div>

            {antiCopyConfig.enabled && (
              <>
                <div className="anticopy-preset-row">
                  {(
                    [
                      ['subtle-notary', t.sigVaultPresetNotary],
                      ['banknote-guilloche', t.sigVaultPresetGuilloche],
                      ['forensic-shield', t.sigVaultPresetForensic],
                    ] as [SignatureWatermarkPreset, string][]
                  ).map(([presetId, label]) => (
                    <button
                      key={presetId}
                      type="button"
                      className={`anticopy-preset-btn ${
                        antiCopyConfig.preset === presetId ? 'active' : ''
                      }`}
                      onClick={() =>
                        onChangeAntiCopyConfig(
                          createPresetAntiCopyConfig(presetId, {
                            purposeNote: antiCopyConfig.purposeNote,
                            fuseIntoPageRasterOnFlatten:
                              antiCopyConfig.fuseIntoPageRasterOnFlatten,
                          })
                        )
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  className="text-input anticopy-purpose-input"
                  value={antiCopyConfig.purposeNote}
                  onChange={(e) =>
                    onChangeAntiCopyConfig({ ...antiCopyConfig, purposeNote: e.target.value })
                  }
                  placeholder={t.sigVaultPurposePlaceholder}
                />

                <label className="vault-anticopy-subcheck">
                  <input
                    type="checkbox"
                    checked={antiCopyConfig.fuseIntoPageRasterOnFlatten}
                    onChange={(e) =>
                      onChangeAntiCopyConfig({
                        ...antiCopyConfig,
                        fuseIntoPageRasterOnFlatten: e.target.checked,
                      })
                    }
                  />
                  <span>{t.sigVaultFuseRasterLabel}</span>
                </label>
              </>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-xs"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => forensicInspectInputRef.current?.click()}
              title={t.sigVaultInspectTitle}
            >
              <SearchCheck size={12} /> {t.sigVaultInspectBtn}
            </button>

            {forensicInspectResult && (
              <div
                className={`forensic-verify-box ${
                  forensicInspectResult.found && forensicInspectResult.verifiedCrc ? 'found' : 'none'
                }`}
              >
                {forensicInspectResult.found ? (
                  <>
                    <strong>
                      {forensicInspectResult.verifiedCrc
                        ? t.sigVaultForensicVerified
                        : t.sigVaultForensicCrcMismatch}
                    </strong>
                    <span>
                      {fmt(t.sigVaultForensicDoc, {
                        doc: forensicInspectResult.docName || t.sigVaultForensicUnknownDoc,
                      })}
                    </span>
                    <span>
                      {fmt(t.sigVaultForensicHashDate, {
                        hash: forensicInspectResult.docHash || '',
                        date: forensicInspectResult.dateIso || '',
                      })}
                    </span>
                    {forensicInspectResult.purpose && (
                      <span>
                        {fmt(t.sigVaultForensicPurpose, {
                          purpose: forensicInspectResult.purpose,
                        })}
                      </span>
                    )}
                  </>
                ) : (
                  <span>{t.sigVaultForensicNone}</span>
                )}
              </div>
            )}
          </div>

          {unflattenedCount > 0 && (
            <div className="unflattened-banner">
              <span>
                {fmt(unflattenedCount === 1 ? t.sigVaultPlacedOne : t.sigVaultPlacedMany, {
                  count: unflattenedCount,
                })}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onFlattenAll}>
                <CheckCheck size={14} /> {t.sigVaultFlattenAllBtn}
              </button>
            </div>
          )}

          <div className="vault-list">
            {signatures.length === 0 ? (
              <div className="vault-empty">
                <Stamp size={28} />
                <p>{t.sigVaultEmptyTitle}</p>
                <span>{t.sigVaultEmptyDesc}</span>
              </div>
            ) : (
              signatures.map((sig) => (
                <div key={sig.id} className="vault-item">
                  <button
                    type="button"
                    className="vault-item-stamp-btn"
                    onClick={() => onPlaceSignature(sig)}
                    title={fmt(t.sigVaultPlaceTitle, {
                      name: sig.name,
                      page: activePageNumber,
                    })}
                  >
                    <div className="vault-sig-preview">
                      <img src={sig.dataUrl} alt={sig.name} />
                    </div>
                    <div className="vault-item-meta">
                      <span className="vault-item-name">{sig.name}</span>
                      <span className="vault-item-hint">
                        {fmt(t.sigVaultClickToPlace, { page: activePageNumber })}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="vault-delete-btn"
                    onClick={() => onDeleteSavedSignature(sig.id)}
                    title={t.sigVaultDeleteTitle}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* AES-256-GCM Encrypted Cross-Device Vault Backup (.pdfvault) */}
          <div className="vault-crypto-card">
            <div className="vault-crypto-top">
              <span className="vault-crypto-title">
                <KeyRound size={13} /> {t.sigVaultSyncTitle}
              </span>
              <div className="vault-crypto-btns">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={signatures.length === 0}
                  onClick={() => {
                    setSyncMsg('');
                    setSyncMode(syncMode === 'export' ? 'idle' : 'export');
                  }}
                  title={t.sigVaultBackupTitle}
                >
                  <DownloadCloud size={13} /> {t.sigVaultBackupBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setSyncMsg('');
                    setSyncMode(syncMode === 'import' ? 'idle' : 'import');
                  }}
                  title={t.sigVaultRestoreTitle}
                >
                  <UploadCloud size={13} /> {t.sigVaultRestoreBtn}
                </button>
              </div>
            </div>

            {syncMode !== 'idle' && (
              <div className="vault-crypto-form">
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder={t.sigVaultSyncPassphrasePlaceholder}
                  className="text-input"
                />
                <input
                  ref={importFileRef}
                  type="file"
                  accept=".pdfvault,application/json"
                  hidden
                  onChange={handleEncryptedImportFile}
                />
                {syncMode === 'export' ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm btn-block"
                    disabled={passphrase.length < 4}
                    onClick={handleEncryptedExport}
                  >
                    {t.sigVaultEncryptSaveBtn}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm btn-block"
                    disabled={passphrase.length < 4}
                    onClick={() => importFileRef.current?.click()}
                  >
                    {t.sigVaultChooseDecryptBtn}
                  </button>
                )}
              </div>
            )}

            {syncMsg && <span className="vault-sync-status">{syncMsg}</span>}
          </div>
        </>
      )}
    </aside>
  );
};
