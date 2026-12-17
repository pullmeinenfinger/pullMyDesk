import type {
  LocalSigningCertificate,
  SavedSignature,
  TrustedRootCaEntry,
  VaultEncryptionStatus,
} from '../types/pdf';
import {
  clearCachedKeystoreInMemory,
  loadLocalCertificatesAsync,
  loadTrustedRootCasAsync,
  saveLocalCertificatesAsync,
  saveTrustedRootCasAsync,
} from './digitalSignatureEngine';
import {
  disableMasterPassphraseMode,
  enableMasterPassphraseMode,
  getVaultEncryptionStatus,
  lockVaultSession,
  unlockVaultWithMasterPassphrase,
} from './encryptedStorageVault';
import { loadSavedSignatures, persistSignatures } from './signatureVault';

export interface DecryptedVaultSnapshot {
  signatures: SavedSignature[];
  certificates: LocalSigningCertificate[];
  trustedRootCas: TrustedRootCaEntry[];
  status: VaultEncryptionStatus;
}

/**
 * Enables PBKDF2-SHA256 (210K) + AES-256-GCM Master Passphrase protection across
 * visual signatures, X.509 private keys, and Trusted Government Root CAs.
 */
export async function enableAllVaultsMasterPassphrase(
  passphrase: string
): Promise<DecryptedVaultSnapshot> {
  const [signatures, certificates, trustedRootCas] = await Promise.all([
    loadSavedSignatures(),
    loadLocalCertificatesAsync(),
    loadTrustedRootCasAsync(),
  ]);

  await enableMasterPassphraseMode(passphrase);

  await Promise.all([
    persistSignatures(signatures),
    saveLocalCertificatesAsync(certificates),
    saveTrustedRootCasAsync(trustedRootCas),
  ]);

  return {
    signatures,
    certificates,
    trustedRootCas,
    status: getVaultEncryptionStatus(),
  };
}

/**
 * Unlocks all encrypted vaults with the user's Master Passphrase.
 */
export async function unlockAllVaultsWithPassphrase(
  passphrase: string
): Promise<DecryptedVaultSnapshot> {
  await unlockVaultWithMasterPassphrase(passphrase);
  const [signatures, certificates, trustedRootCas] = await Promise.all([
    loadSavedSignatures(),
    loadLocalCertificatesAsync(),
    loadTrustedRootCasAsync(),
  ]);
  return {
    signatures,
    certificates,
    trustedRootCas,
    status: getVaultEncryptionStatus(),
  };
}

/**
 * Immediately clears derived keys & decrypted private key caches from volatile RAM.
 */
export function lockAllVaults(): VaultEncryptionStatus {
  lockVaultSession();
  clearCachedKeystoreInMemory();
  return getVaultEncryptionStatus();
}

/**
 * Disables Master Passphrase lock and re-encrypts all vaults using the automatic
 * non-extractable AES-256-GCM Device Key (still 100% encrypted at rest).
 */
export async function disableAllVaultsMasterPassphrase(
  currentPassphrase: string
): Promise<DecryptedVaultSnapshot> {
  await unlockVaultWithMasterPassphrase(currentPassphrase);
  const [signatures, certificates, trustedRootCas] = await Promise.all([
    loadSavedSignatures(),
    loadLocalCertificatesAsync(),
    loadTrustedRootCasAsync(),
  ]);

  await disableMasterPassphraseMode(currentPassphrase);

  await Promise.all([
    persistSignatures(signatures),
    saveLocalCertificatesAsync(certificates),
    saveTrustedRootCasAsync(trustedRootCas),
  ]);

  return {
    signatures,
    certificates,
    trustedRootCas,
    status: getVaultEncryptionStatus(),
  };
}
