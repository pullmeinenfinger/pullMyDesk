import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileKey2,
  FileLock2,
  FileUp,
  Globe,
  KeyRound,
  Landmark,
  Lock,
  LockOpen,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  DigitalSignOptions,
  LocalSigningCertificate,
  PdfPermissionsConfig,
  PdfSignatureProfile,
  PreparedExternalSigningSession,
  SignatureKeyAlgorithm,
  TrustedRootCaEntry,
  VerifiedPdfSignatureInfo,
} from '../types/pdf';
import {
  DEFAULT_PDF_PERMISSIONS,
  encryptPdfBytes,
  inspectPdfEncryptionState,
  unlockEncryptedPdfBytes,
} from '../services/pdfSecurityEngine';
import {
  GOVERNMENT_AUTHORITY_CATALOG,
  type GovernmentAuthorityExample,
  exportCertificatePemBundle,
  exportCertificatePkcs12Bundle,
  finalizeExternalCmsSignature,
  generateGovernmentSandboxChain,
  generateLocalSigningCertificate,
  importPemCertificateBundle,
  importPkcs12CertificateBundle,
  importTrustedRootCaBytes,
  loadLocalCertificatesAsync,
  loadTrustedRootCasAsync,
  prepareExternalPdfSigningSession,
  saveLocalCertificatesAsync,
  saveTrustedRootCasAsync,
  signPdfWithCertificate,
  verifyPdfDigitalSignatures,
} from '../services/digitalSignatureEngine';
import {
  getVaultEncryptionStatus,
  VaultLockedError,
} from '../services/encryptedStorageVault';
import { unlockAllVaultsWithPassphrase } from '../services/vaultSecurityManager';
import { useUiPreferences } from '../i18n/I18nContext';
import { TRANSLATIONS, type formatI18n, type UiDictionary } from '../i18n/translations';

export type SecurityTab = 'protect' | 'unlock' | 'certificates';
type FormatFn = typeof formatI18n;

interface SecurityStudioModalProps {
  isOpen: boolean;
  initialTab?: SecurityTab;
  fileName: string;
  sourceBytes: Uint8Array | null;
  pageCount: number;
  activePageIndex: number;
  verifiedSignatures: VerifiedPdfSignatureInfo[];
  onClose: () => void;
  onOpenUnlockedPdf: (bytes: Uint8Array, unlockedFileName: string, methodLabel: string) => void;
  onApplySignedPdf: (signedBytes: Uint8Array, signerName: string) => Promise<void>;
  onToast: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerDownload(bytes: Uint8Array, downloadName: string, mime = 'application/pdf') {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = downloadName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

type SealCornerPreset = 'bottom-right' | 'bottom-left' | 'top-right';

const SEAL_POSITIONS: Record<
  SealCornerPreset,
  { xPercent: number; yPercent: number; widthPercent: number; heightPercent: number }
> = {
  'bottom-right': { xPercent: 56, yPercent: 84, widthPercent: 38, heightPercent: 10 },
  'bottom-left': { xPercent: 6, yPercent: 84, widthPercent: 38, heightPercent: 10 },
  'top-right': { xPercent: 56, yPercent: 6, widthPercent: 38, heightPercent: 10 },
};

function getGovCatalogCopy(
  ex: GovernmentAuthorityExample,
  t: UiDictionary
): { title: string; law: string; authorities: string; format: string } {
  switch (ex.id) {
    case 'tr-btk-5070':
      return {
        title: t.secGovCatTrTitle,
        law: t.secGovCatTrLaw,
        authorities: ex.authorities,
        format: t.secGovCatTrFmt,
      };
    case 'de-eidas-qes':
      return {
        title: t.secGovCatDeTitle,
        law: t.secGovCatDeLaw,
        authorities: ex.authorities,
        format: t.secGovCatDeFmt,
      };
    case 'eu-eidas-eutl':
      return {
        title: t.secGovCatEuTitle,
        law: ex.lawOrStandard,
        authorities: ex.authorities,
        format: t.secGovCatEuFmt,
      };
    case 'us-fpki-piv':
      return {
        title: t.secGovCatUsTitle,
        law: ex.lawOrStandard,
        authorities: ex.authorities,
        format: t.secGovCatUsFmt,
      };
    default:
      return {
        title: ex.title,
        law: ex.lawOrStandard,
        authorities: ex.authorities,
        format: ex.typicalFormat,
      };
  }
}

function localizeDigestAlg(alg: string, t: UiDictionary): string {
  return alg === 'Unknown' ? t.secUnknown : alg;
}

function localizeSigAlg(alg: string, t: UiDictionary, fmt: FormatFn): string {
  if (alg === 'Unknown') return t.secUnknown;
  if (alg === 'Unknown Algorithm') return t.secUnknownAlgorithm;
  const curveMatch = alg.match(/^ECDSA \(Unsupported Curve (.+)\)$/);
  if (curveMatch) return fmt(t.secUnsupportedCurve, { curve: curveMatch[1] });
  return alg;
}

function localizePubKeyAlg(alg: string, t: UiDictionary): string {
  return alg === 'Unknown Public Key' ? t.secUnknownPublicKey : alg;
}

function localizeCertOrganization(org: string, t: UiDictionary): string {
  if (org === 'pullMyDesk Self-Certified' || org === 'LocalPDF Self-Certified') return t.secDefaultSelfCertifiedOrg;
  if (org === 'Imported X.509 Identity') return t.secOrgImportedX509;
  if (org === 'pullMyDesk Verified' || org === 'LocalPDF Verified') return t.secDefaultOrg;
  return org;
}

function localizeVerificationSummary(
  sig: VerifiedPdfSignatureInfo,
  t: UiDictionary,
  fmt: FormatFn
): string {
  const trustSuffix =
    sig.trustStatus === 'qes-qualified'
      ? fmt(t.secSigSummaryTrustQualified, {
          root: sig.matchedTrustedRootLabel || t.secTrustFallbackTrustedCa,
        })
      : sig.trustStatus === 'gov-ca-verified'
        ? fmt(t.secSigSummaryTrustRoot, {
            root: sig.matchedTrustedRootLabel || t.secTrustFallbackGovCa,
          })
        : '';

  const padesLevel = sig.padesLevel || 'PKCS#7';
  const sigAlg = localizeSigAlg(sig.signatureAlgorithm, t, fmt);
  const pubKey = localizePubKeyAlg(sig.certificate?.publicKeyAlgorithm || t.secUnknownPublicKey, t);

  if (sig.verificationStatus === 'valid') {
    return fmt(t.secSigSummaryValid, { padesLevel, sigAlg, pubKey, trustSuffix });
  }
  if (sig.verificationStatus === 'valid-with-incremental-updates') {
    return fmt(t.secSigSummaryIncremental, { padesLevel, sigAlg, trustSuffix });
  }
  if (sig.verificationStatus === 'tampered') {
    if (!sig.documentDigestMatches) {
      return fmt(t.secSigSummaryTamperedDigest, {
        digestAlg: localizeDigestAlg(sig.digestAlgorithm, t),
      });
    }
    return fmt(t.secSigSummaryTamperedSig, { sigAlg });
  }

  if (!sig.byteRangeValid) return t.secSigSummaryInvalidByteRange;
  if (sig.verificationSummary.startsWith('Could not extract ASN.1 DER CMS payload')) {
    return t.secSigSummaryMissingCms;
  }
  const parsePrefix = 'Could not verify ASN.1 CMS payload: ';
  if (sig.verificationSummary.startsWith(parsePrefix)) {
    const rawReason = sig.verificationSummary.slice(parsePrefix.length);
    const localizedReason = localizeSecurityError(new Error(rawReason), rawReason, t, fmt);
    return fmt(t.secSigSummaryParseError, { reason: localizedReason });
  }
  return sig.verificationSummary;
}

function localizeVerificationCheck(rawCheck: string, t: UiDictionary, fmt: FormatFn): string {
  let localizedPrefix = '';
  let body = rawCheck;
  if (rawCheck.startsWith('PASS:')) {
    localizedPrefix = t.secChkPrefixPass;
    body = rawCheck.slice('PASS:'.length).trim();
  } else if (rawCheck.startsWith('FAIL:')) {
    localizedPrefix = t.secChkPrefixFail;
    body = rawCheck.slice('FAIL:'.length).trim();
  } else if (rawCheck.startsWith('WARN:')) {
    localizedPrefix = t.secChkPrefixWarn;
    body = rawCheck.slice('WARN:'.length).trim();
  } else if (rawCheck.startsWith('INFO:')) {
    localizedPrefix = t.secChkPrefixInfo;
    body = rawCheck.slice('INFO:'.length).trim();
  } else if (rawCheck.startsWith('NOTE:')) {
    localizedPrefix = t.secChkPrefixNote;
    body = rawCheck.slice('NOTE:'.length).trim();
  } else {
    return rawCheck;
  }

  let localizedBody = body;
  if (body === '/ByteRange offsets are out of document bounds.') {
    localizedBody = t.secChkByteRangeOutOfBounds;
  } else if (body === '/ByteRange spans 100% of PDF bytes outside /Contents.') {
    localizedBody = t.secChkByteRangeFull;
  } else if (body === 'Missing or empty /Contents PKCS#7 payload.') {
    localizedBody = t.secChkMissingCms;
  } else if (body === 'ETSI PAdES signingCertificateV2 (RFC 5035) authenticated attribute present.') {
    localizedBody = t.secChkSigningCertV2;
  } else if (body === 'RFC 3161 Timestamp Token (PAdES-B-T) present in unsignedAttrs.') {
    localizedBody = t.secChkRfc3161Tsa;
  } else if (body === 'Self-signed X.509 certificate signature verified.') {
    localizedBody = t.secChkSelfSignedPass;
  } else if (body === 'X.509 certificate self-signature check failed.') {
    localizedBody = t.secChkSelfSignedFail;
  } else if (
    body ===
    'External issuer CA certificate is not embedded or imported in Trusted Gov Root Store (leaf signature verified directly).'
  ) {
    localizedBody = t.secChkExternalIssuerInfo;
  } else if (body === 'X.509 certificate chain cryptographic verification failed.') {
    localizedBody = t.secChkChainFailed;
  } else {
    let m: RegExpMatchArray | null;
    if (
      (m = body.match(
        /^\/ByteRange covers (\d+) of (\d+) bytes \(incremental update appended after signing\)\.$/
      ))
    ) {
      localizedBody = fmt(t.secChkByteRangeIncremental, { covered: m[1], total: m[2] });
    } else if (
      (m = body.match(/^Parsed ASN\.1 DER CMS SignedData \((\d+) embedded X\.509 certificates?\)\.$/))
    ) {
      localizedBody = fmt(m[1] === '1' ? t.secChkParsedCmsOne : t.secChkParsedCmsMany, {
        count: m[1],
      });
    } else if (
      (m = body.match(
        /^eIDAS qcStatements detected — (QSeal \(Qualified Electronic Seal\)|QES \(Qualified Electronic Signature\))( \+ Hardware QSCD \/ Smart Card)?\.$/
      ))
    ) {
      localizedBody = fmt(t.secChkQcStatements, {
        qcType: m[1].startsWith('QSeal') ? t.secChkQcSeal : t.secChkQcQes,
        sscd: m[2] ? t.secChkQcSscdSuffix : '',
      });
    } else if ((m = body.match(/^Document (.+) matches authenticated CMS messageDigest byte-for-byte\.$/))) {
      localizedBody = fmt(t.secChkDigestMatch, { alg: m[1] });
    } else if (
      (m = body.match(
        /^Document (.+) DOES NOT match CMS messageDigest — PDF bytes were altered after signing!$/
      ))
    ) {
      localizedBody = fmt(t.secChkDigestMismatch, { alg: m[1] });
    } else if (
      (m = body.match(/^(.+) public-key cryptographic signature verified against (.+) X\.509 SPKI\.$/))
    ) {
      localizedBody = fmt(t.secChkSigVerified, {
        sigAlg: localizeSigAlg(m[1], t, fmt),
        pubKey: localizePubKeyAlg(m[2], t),
      });
    } else if ((m = body.match(/^(.+) cryptographic signature verification FAILED!$/))) {
      localizedBody = fmt(t.secChkSigFailed, { sigAlg: localizeSigAlg(m[1], t, fmt) });
    } else if (
      (m = body.match(
        /^Verified (\d+) X\.509 chain links? cryptographically anchored to Trusted Root CA "(.+)"\.$/
      ))
    ) {
      localizedBody = fmt(m[1] === '1' ? t.secChkChainRootOne : t.secChkChainRootMany, {
        links: m[1],
        root: m[2],
      });
    } else if (
      (m = body.match(
        /^Verified (\d+) embedded X\.509 certificate chain links? \(import issuer Root CA to establish government trust anchor\)\.$/
      ))
    ) {
      localizedBody = fmt(m[1] === '1' ? t.secChkChainEmbeddedOne : t.secChkChainEmbeddedMany, {
        links: m[1],
      });
    } else if ((m = body.match(/^Signer certificate expired on (\d{4}-\d{2}-\d{2})\.$/))) {
      localizedBody = fmt(t.secChkCertExpiredOn, { date: m[1] });
    } else if (rawCheck.startsWith('FAIL:')) {
      const mapped = localizeSecurityError(new Error(body), '', t, fmt);
      if (mapped) localizedBody = mapped;
    }
  }

  return `${localizedPrefix} ${localizedBody}`;
}

function localizeGovAuthorityHint(hint: string, t: UiDictionary): string {
  const map: Record<string, string> = {
    'TR · Mali Mühür / Kamu SM (5070)': t.secGovHintTrMaliMuhur,
    'TR · e-İmza / BTK Qualified CA (5070)': t.secGovHintTrEimza,
    'DE · German eIDAS / Gov Qualified CA': t.secGovHintDeGov,
    'EU · eIDAS Qualified Trust Service Provider': t.secGovHintEuQtsp,
    'US · Federal PKI / PIV-CAC Government CA': t.secGovHintUsFpki,
    'UK · Government PKI Authority': t.secGovHintUkGov,
    'eIDAS Qualified Electronic Seal (QSeal)': t.secGovHintEidasQseal,
    'eIDAS Qualified Signature (QES / Hardware QSCD)': t.secGovHintEidasQesSscd,
    'eIDAS Qualified Electronic Signature (QES)': t.secGovHintEidasQes,
  };
  return map[hint] || hint;
}

function localizeCertUsageLabel(label: string, t: UiDictionary): string {
  const map: Record<string, string> = {
    'Digital Signature': t.secKuDigitalSig,
    'Content Commitment (Non-Repudiation)': t.secKuContentCommitment,
    'Key Encipherment': t.secKuKeyEncipherment,
    'Data Encipherment': t.secKuDataEncipherment,
    'Key Agreement': t.secKuKeyAgreement,
    'Certificate Sign': t.secKuCertSign,
    'CRL Sign': t.secKuCrlSign,
    'Encipher Only': t.secKuEncipherOnly,
    'Decipher Only': t.secKuDecipherOnly,
    'Server Auth': t.secEkuServerAuth,
    'Client Auth': t.secEkuClientAuth,
    'Code Signing': t.secEkuCodeSigning,
    'Email Protection': t.secEkuEmailProtection,
    'RFC 3161 Timestamping': t.secEkuRfc3161Tsa,
    'OCSP Signing': t.secEkuOcspSigning,
    'Document Signing': t.secEkuDocSigning,
    'Adobe Authentic Documents Trust': t.secEkuAdobeTrust,
    'Smart Card Logon': t.secEkuSmartCardLogon,
    'PKINIT Client Auth': t.secEkuPkinitClientAuth,
  };
  return map[label] || label;
}

function localizeSecurityError(
  err: unknown,
  fallback: string,
  t: UiDictionary,
  fmt: FormatFn
): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  const msg = err.message;
  const exactMap: Record<string, string> = {
    'Please set an Open Password or Permissions Owner Password.': t.secErrEnterPassword,
    'Signature & Certificate Vault is locked. Enter your Master Passphrase to unlock.':
      t.secErrVaultLocked,
    'Master Vault Passphrase must be at least 6 characters.': t.secErrVaultMinLen,
    'Incorrect Master Vault Passphrase.': t.secErrVaultPassphrase,
    'Decrypted block length invalid (wrong PKCS#12 password?)': t.secErrP12WrongPassword,
    'Invalid PKCS#7 padding (incorrect password or unsupported cipher).':
      t.secErrP12InvalidPadding,
    'Corrupted PKCS#7 padding (incorrect password).': t.secErrP12CorruptPadding,
    'Invalid 3DES-CBC ciphertext block length.': t.secErrP12InvalidBlock,
    'Invalid RC2-CBC ciphertext length.': t.secErrP12InvalidRc2,
    'Failed to decrypt PBES2 AES-CBC payload — incorrect password.': t.secErrPbes2WrongPwd,
    'Malformed EncryptedPrivateKeyInfo ASN.1 structure.': t.secErrMalformedEncKey,
    'Not a valid ASN.1 PKCS#12 (.p12 / .pfx) file.': t.secErrInvalidP12File,
    'Malformed PKCS#12 AuthSafe ContentInfo.': t.secErrMalformedAuthSafe,
    'No private key found inside this PKCS#12 (.p12/.pfx) container.': t.secErrP12NoKey,
    'No X.509 certificate found inside this PKCS#12 (.p12/.pfx) container.': t.secErrP12NoCert,
    'Could not import PKCS#8 private key (supported algorithms: RSA-2048/3072/4096 and ECDSA P-256/P-384/P-521).':
      t.secErrImportPkcs8,
    'No valid X.509 Root CA certificate found in the uploaded file.': t.secErrNoRootCaFound,
    'Choose a PKCS#12 (.p12) export password of at least 4 characters.': t.secErrP12ExportMinLen,
    'PEM file must contain -----BEGIN CERTIFICATE----- and -----BEGIN [ENCRYPTED] PRIVATE KEY----- (PKCS#8).':
      t.secErrInvalidPemStructure,
    'This PEM private key is password-encrypted. Please enter its password.':
      t.secErrPemNeedsPassword,
    'TSA server returned a response without a valid RFC 3161 timeStampToken.':
      t.secErrTsaInvalidToken,
    'Could not locate /Contents signature placeholder in serialized PDF.':
      t.secErrMissingContentsSlot,
    'Could not locate /ByteRange sentinel in serialized PDF.': t.secErrMissingByteRange,
    'ByteRange string exceeded reserved sentinel width.': t.secErrByteRangeOverflow,
    'External signature file is not a valid ASN.1 DER CMS / PKCS#7 SignedData (.p7s).':
      t.secErrInvalidExternalP7s,
  };
  if (exactMap[msg]) return exactMap[msg];

  let m: RegExpMatchArray | null;
  if ((m = msg.match(/^Unsupported PBES2 KDF OID:\s*(.+)$/))) {
    return fmt(t.secErrUnsupportedPbes2Kdf, { oid: m[1] });
  }
  if ((m = msg.match(/^Unsupported PBES2 encryption cipher OID:\s*(.+)$/))) {
    return fmt(t.secErrUnsupportedPbes2Cipher, { oid: m[1] });
  }
  if ((m = msg.match(/^Unsupported PKCS#12 \/ PKCS#8 encryption OID:\s*(.+)$/))) {
    return fmt(t.secErrUnsupportedPkcsOid, { oid: m[1] });
  }
  if ((m = msg.match(/^Unsupported PKCS#12 AuthSafe type:\s*(.+)$/))) {
    return fmt(t.secErrUnsupportedAuthSafe, { oid: m[1] });
  }
  if ((m = msg.match(/^TSA server responded with HTTP (\d+)$/))) {
    return fmt(t.secErrTsaHttp, { status: m[1] });
  }
  if ((m = msg.match(/^CMS signature \((\d+) B\) exceeds reserved \/Contents slot \((\d+) B\)\.$/))) {
    return fmt(t.secErrCmsTooLarge, { sigBytes: m[1], maxBytes: m[2] });
  }
  if (
    msg.startsWith('ASN.1 ') ||
    msg === 'Invalid X.509 Certificate ASN.1 structure' ||
    msg === 'Invalid TBSCertificate structure' ||
    msg === 'Truncated TBSCertificate fields'
  ) {
    return t.secErrAsn1Malformed;
  }
  return fallback;
}

export const SecurityStudioModal: React.FC<SecurityStudioModalProps> = ({
  isOpen,
  initialTab = 'protect',
  fileName,
  sourceBytes,
  pageCount,
  activePageIndex,
  verifiedSignatures,
  onClose,
  onOpenUnlockedPdf,
  onApplySignedPdf,
  onToast,
}) => {
  const { t, fmt, locale } = useUiPreferences();
  const [tab, setTab] = useState<SecurityTab>(initialTab);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // --- Tab 1: Password Protect & Permissions ---
  const [userPassword, setUserPassword] = useState<string>('');
  const [ownerPassword, setOwnerPassword] = useState<string>('');
  const [showUserPwd, setShowUserPwd] = useState<boolean>(false);
  const [showOwnerPwd, setShowOwnerPwd] = useState<boolean>(false);
  const [permissions, setPermissions] = useState<PdfPermissionsConfig>({
    ...DEFAULT_PDF_PERMISSIONS,
  });

  // --- Tab 2: Unlock Encrypted PDF ---
  const [unlockTargetName, setUnlockTargetName] = useState<string>('');
  const [unlockTargetBytes, setUnlockTargetBytes] = useState<Uint8Array | null>(null);
  const [unlockPassword, setUnlockPassword] = useState<string>('');
  const [showUnlockPwd, setShowUnlockPwd] = useState<boolean>(false);
  const [currentDocEncrypted, setCurrentDocEncrypted] = useState<boolean>(false);
  const unlockFileInputRef = useRef<HTMLInputElement | null>(null);

  // --- Tab 3: X.509, Government .p12/.pfx, PAdES-B & Smart-Card Signing ---
  const [certs, setCerts] = useState<LocalSigningCertificate[]>([]);
  const [trustedRoots, setTrustedRoots] = useState<TrustedRootCaEntry[]>([]);
  const [selectedCertId, setSelectedCertId] = useState<string>('');
  const [vaultLocked, setVaultLocked] = useState<boolean>(false);
  const [vaultUnlockPwd, setVaultUnlockPwd] = useState<string>('');
  const [showNewCertForm, setShowNewCertForm] = useState<boolean>(false);
  const [newCn, setNewCn] = useState<string>('');
  const [newOrg, setNewOrg] = useState<string>(() => t.secDefaultOrg);
  const [newEmail, setNewEmail] = useState<string>('');
  const [newCountry, setNewCountry] = useState<string>('DE');
  const [newKeyAlg, setNewKeyAlg] = useState<SignatureKeyAlgorithm>('RSA');

  // Password-protected .p12 / .pfx or encrypted .pem import drawer
  const [pendingP12File, setPendingP12File] = useState<{ name: string; bytes: Uint8Array; isPem?: boolean; pemText?: string } | null>(null);
  const [importKeyPassword, setImportKeyPassword] = useState<string>('');
  const [p12ExportCertId, setP12ExportCertId] = useState<string | null>(null);
  const [p12ExportPwd, setP12ExportPwd] = useState<string>('');

  // Signing workflow mode (Software / Imported .p12 vs Hardware Smart-Card USB e-İmza .p7s)
  const [signingMode, setSigningMode] = useState<'certificate' | 'hardware-token'>('certificate');
  const [sigProfile, setSigProfile] = useState<PdfSignatureProfile>('pades-b');
  const [tsaUrl, setTsaUrl] = useState<string>('');
  const [signPageIdx, setSignPageIdx] = useState<number>(0);
  const [signReason, setSignReason] = useState<string>(() => t.secDefaultSignReason);
  const [signLocation, setSignLocation] = useState<string>(() => t.secDefaultSignLocation);
  const [visibleSeal, setVisibleSeal] = useState<boolean>(true);
  const [sealPreset, setSealPreset] = useState<SealCornerPreset>('bottom-right');
  const [localVerifiedSigs, setLocalVerifiedSigs] =
    useState<VerifiedPdfSignatureInfo[]>(verifiedSignatures);

  // Two-step Hardware Smart-Card / USB Token session state
  const [hwSignerLabel, setHwSignerLabel] = useState<string>(() => t.secDefaultHwSigner);
  const [hwAuthorityLabel, setHwAuthorityLabel] = useState<string>(() => t.secDefaultHwAuthority);
  const [externalSession, setExternalSession] = useState<PreparedExternalSigningSession | null>(null);

  // Trusted Government Root CA import region tag
  const [rootImportRegion, setRootImportRegion] = useState<string>('DE');

  const prevLocaleRef = useRef(locale);
  useEffect(() => {
    const prevLocale = prevLocaleRef.current;
    if (prevLocale === locale) return;
    const prevT = TRANSLATIONS[prevLocale];
    setNewOrg((cur) => (cur === prevT.secDefaultOrg ? t.secDefaultOrg : cur));
    setSignReason((cur) => (cur === prevT.secDefaultSignReason ? t.secDefaultSignReason : cur));
    setSignLocation((cur) => (cur === prevT.secDefaultSignLocation ? t.secDefaultSignLocation : cur));
    setHwSignerLabel((cur) => (cur === prevT.secDefaultHwSigner ? t.secDefaultHwSigner : cur));
    setHwAuthorityLabel((cur) =>
      cur === prevT.secDefaultHwAuthority ? t.secDefaultHwAuthority : cur
    );
    prevLocaleRef.current = locale;
  }, [locale, t]);

  const pemImportInputRef = useRef<HTMLInputElement | null>(null);
  const p12ImportInputRef = useRef<HTMLInputElement | null>(null);
  const rootCaImportInputRef = useRef<HTMLInputElement | null>(null);
  const externalP7sInputRef = useRef<HTMLInputElement | null>(null);

  const hydrateEncryptedKeystore = async () => {
    const status = getVaultEncryptionStatus();
    if (status.isLocked) {
      setVaultLocked(true);
      setCerts([]);
      setTrustedRoots([]);
      return;
    }
    try {
      const [loadedCerts, loadedRoots] = await Promise.all([
        loadLocalCertificatesAsync(),
        loadTrustedRootCasAsync(),
      ]);
      setVaultLocked(false);
      setCerts(loadedCerts);
      setTrustedRoots(loadedRoots);
      if (loadedCerts.length > 0 && !loadedCerts.some((c) => c.id === selectedCertId)) {
        setSelectedCertId(loadedCerts[0].id);
      }
      if (loadedCerts.length === 0) {
        setShowNewCertForm(true);
      }
    } catch (err) {
      if (err instanceof VaultLockedError) {
        setVaultLocked(true);
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setErrorMsg('');
    setSuccessMsg('');
    setExternalSession(null);
    setSignPageIdx(Math.max(0, Math.min(Math.max(0, pageCount - 1), activePageIndex)));
    void hydrateEncryptedKeystore();
  }, [isOpen, initialTab, activePageIndex, pageCount]);

  useEffect(() => {
    setLocalVerifiedSigs(verifiedSignatures);
  }, [verifiedSignatures]);

  useEffect(() => {
    if (!isOpen || !sourceBytes) {
      setCurrentDocEncrypted(false);
      return;
    }
    inspectPdfEncryptionState(sourceBytes)
      .then((res) => setCurrentDocEncrypted(res.isEncrypted))
      .catch(() => setCurrentDocEncrypted(false));

    verifyPdfDigitalSignatures(sourceBytes)
      .then((sigs) => setLocalVerifiedSigs(sigs))
      .catch(() => {});
  }, [isOpen, sourceBytes]);

  if (!isOpen) return null;

  const activeCert = certs.find((c) => c.id === selectedCertId) || null;

  const applyPermissionPreset = (mode: 'strict' | 'forms-print' | 'all') => {
    if (mode === 'strict') {
      setPermissions({
        allowPrinting: false,
        allowHighResPrint: false,
        allowModifying: false,
        allowCopying: false,
        allowAnnotatingAndForms: false,
        allowPageAssembly: false,
      });
    } else if (mode === 'forms-print') {
      setPermissions({ ...DEFAULT_PDF_PERMISSIONS });
    } else {
      setPermissions({
        allowPrinting: true,
        allowHighResPrint: true,
        allowModifying: true,
        allowCopying: true,
        allowAnnotatingAndForms: true,
        allowPageAssembly: true,
      });
    }
  };

  const handleEncryptAndDownload = async () => {
    if (!sourceBytes) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (!userPassword.trim() && !ownerPassword.trim()) {
      setErrorMsg(t.secErrEnterPassword);
      return;
    }
    setBusy(true);
    try {
      const encryptedBytes = await encryptPdfBytes(sourceBytes, {
        userPassword,
        ownerPassword: ownerPassword || userPassword,
        permissions,
      });
      const outName = fileName.replace(/\.pdf$/i, '') + '-protected.pdf';
      triggerDownload(encryptedBytes, outName);
      const summary = fmt(t.secSuccessEncrypted, {
        fileName: outName,
        size: formatBytes(encryptedBytes.byteLength),
      });
      setSuccessMsg(summary);
      onToast(summary);
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrEncryptFailed, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handleChooseLockedFile = async (file: File) => {
    setErrorMsg('');
    setSuccessMsg('');
    const buf = await file.arrayBuffer();
    setUnlockTargetName(file.name);
    setUnlockTargetBytes(new Uint8Array(buf));
  };

  const handleUnlockAction = async (destination: 'workspace' | 'download') => {
    const targetBytes = unlockTargetBytes || sourceBytes;
    const targetName = unlockTargetName || fileName;
    if (!targetBytes) {
      setErrorMsg(t.secErrSelectLockedPdf);
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const { bytes, method } = await unlockEncryptedPdfBytes(targetBytes, unlockPassword);
      const methodLabel =
        method === 'lossless-stream' ? t.secMethodLossless : t.secMethodUniversalAes;
      const cleanName = targetName.replace(/(-protected|-locked)?\.pdf$/i, '') + '-unlocked.pdf';

      if (destination === 'download') {
        triggerDownload(bytes, cleanName);
        setSuccessMsg(
          fmt(t.secSuccessUnlockDownload, { fileName: cleanName, method: methodLabel })
        );
        onToast(fmt(t.secToastUnlockDownload, { fileName: cleanName }));
      } else {
        onOpenUnlockedPdf(bytes, cleanName, methodLabel);
        onClose();
      }
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrUnlockFallback, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockKeystoreInModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const snap = await unlockAllVaultsWithPassphrase(vaultUnlockPwd);
      setVaultUnlockPwd('');
      setVaultLocked(false);
      setCerts(snap.certificates);
      setTrustedRoots(snap.trustedRootCas);
      if (snap.certificates.length > 0) setSelectedCertId(snap.certificates[0].id);
      setSuccessMsg(t.secSuccessKeystoreUnlocked);
      if (sourceBytes) {
        const reVerified = await verifyPdfDigitalSignatures(sourceBytes, snap.trustedRootCas);
        setLocalVerifiedSigs(reVerified);
      }
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrVaultPassphrase, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateCertificate = async () => {
    if (!newCn.trim()) {
      setErrorMsg(t.secErrEnterCn);
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const cert = await generateLocalSigningCertificate({
        commonName: newCn,
        organization: newOrg || t.secDefaultSelfCertifiedOrg,
        email: newEmail,
        country: newCountry || 'DE',
        keyAlgorithm: newKeyAlg,
      });
      const updated = [cert, ...certs];
      setCerts(updated);
      await saveLocalCertificatesAsync(updated);
      setSelectedCertId(cert.id);
      setShowNewCertForm(false);
      setNewCn('');
      setSuccessMsg(
        fmt(t.secSuccessCertGenerated, {
          alg: newKeyAlg,
          commonName: cert.commonName,
        })
      );
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrCertGenerateFailed, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateGovSandboxPreset = async (
    preset: 'de-eidas-qes' | 'tr-eimza-5070' | 'us-fpki-piv'
  ) => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const signerName =
        newCn.trim() ||
        (preset === 'tr-eimza-5070'
          ? 'Ayse Yilmaz (5070 Test)'
          : preset === 'de-eidas-qes'
            ? 'Dr. Lukas Weber (eIDAS Test)'
            : 'Jordan Carter (PIV Test)');
      const { leafCert, rootCaEntry } = await generateGovernmentSandboxChain({
        preset,
        signerCommonName: signerName,
        signerEmail: newEmail.trim() || 'signer@gov-sandbox.local',
      });
      const nextCerts = [leafCert, ...certs];
      const nextRoots = [rootCaEntry, ...trustedRoots];
      setCerts(nextCerts);
      setTrustedRoots(nextRoots);
      await Promise.all([
        saveLocalCertificatesAsync(nextCerts),
        saveTrustedRootCasAsync(nextRoots),
      ]);
      setSelectedCertId(leafCert.id);
      setSigProfile('pades-b');
      setShowNewCertForm(false);
      setSuccessMsg(
        fmt(t.secSuccessSandboxCreated, {
          rootLabel: rootCaEntry.label,
          commonName: leafCert.commonName,
        })
      );
      if (sourceBytes) {
        const reVerified = await verifyPdfDigitalSignatures(sourceBytes, nextRoots);
        setLocalVerifiedSigs(reVerified);
      }
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrSandboxFailed, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handleExportPem = (cert: LocalSigningCertificate) => {
    const pem = exportCertificatePemBundle(cert);
    const bytes = new TextEncoder().encode(pem);
    const safeSlug = cert.commonName.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase() || 'signer';
    triggerDownload(bytes, `${safeSlug}-x509-identity.pem`, 'application/x-pem-file');
    onToast(fmt(t.secToastPemExported, { commonName: cert.commonName }));
  };

  const handleExportPkcs12 = async (cert: LocalSigningCertificate) => {
    setErrorMsg('');
    setBusy(true);
    try {
      const p12Bytes = await exportCertificatePkcs12Bundle(cert, p12ExportPwd);
      const safeSlug = cert.commonName.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase() || 'signer';
      triggerDownload(p12Bytes, `${safeSlug}-identity.p12`, 'application/x-pkcs12');
      setP12ExportCertId(null);
      setP12ExportPwd('');
      onToast(fmt(t.secToastP12Exported, { commonName: cert.commonName }));
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrP12ExportFailed, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handleChooseP12File = async (file: File) => {
    setErrorMsg('');
    setSuccessMsg('');
    const buf = await file.arrayBuffer();
    setPendingP12File({ name: file.name, bytes: new Uint8Array(buf), isPem: false });
    setImportKeyPassword('');
  };

  const handleImportPemFile = async (file: File) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const text = await file.text();
      if (text.includes('-----BEGIN ENCRYPTED PRIVATE KEY-----')) {
        setPendingP12File({
          name: file.name,
          bytes: new Uint8Array(0),
          isPem: true,
          pemText: text,
        });
        setImportKeyPassword('');
        return;
      }
      const fallbackName = file.name.replace(/\.(pem|crt|key)$/i, '');
      const imported = await importPemCertificateBundle(text, fallbackName);
      const updated = [imported, ...certs];
      setCerts(updated);
      await saveLocalCertificatesAsync(updated);
      setSelectedCertId(imported.id);
      setShowNewCertForm(false);
      setSuccessMsg(
        fmt(t.secSuccessPemImported, {
          commonName: imported.commonName,
          alg: imported.keyAlgorithm || 'RSA',
        })
      );
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrInvalidPem, t, fmt));
    }
  };

  const handleCompleteProtectedKeyImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingP12File) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const fallbackName = pendingP12File.name.replace(/\.(p12|pfx|pem|crt|key)$/i, '');
      const imported = pendingP12File.isPem
        ? await importPemCertificateBundle(
            pendingP12File.pemText || '',
            fallbackName,
            importKeyPassword
          )
        : await importPkcs12CertificateBundle(
            pendingP12File.bytes,
            importKeyPassword,
            fallbackName
          );
      const updated = [imported, ...certs];
      setCerts(updated);
      await saveLocalCertificatesAsync(updated);
      setSelectedCertId(imported.id);
      setPendingP12File(null);
      setImportKeyPassword('');
      setShowNewCertForm(false);
      const chainCount = imported.caChainDerBase64?.length || 0;
      const alg = imported.keyAlgorithm || 'RSA';
      if (chainCount === 0) {
        setSuccessMsg(
          fmt(t.secSuccessKeyImported, {
            commonName: imported.commonName,
            alg,
          })
        );
      } else {
        setSuccessMsg(
          fmt(
            chainCount === 1
              ? t.secSuccessKeyImportedWithChainOne
              : t.secSuccessKeyImportedWithChainMany,
            {
              commonName: imported.commonName,
              alg,
              chainCount,
            }
          )
        );
      }
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrDecryptContainer, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handleImportTrustedRootFile = async (file: File) => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const added = await importTrustedRootCaBytes(new Uint8Array(buf), {
        labelFallback: file.name.replace(/\.(cer|crt|pem|der)$/i, ''),
        regionCode: rootImportRegion,
        authorityCategory: 'government',
      });
      const existingFps = new Set(trustedRoots.map((r) => r.fingerprintSha256));
      const fresh = added.filter((r) => !existingFps.has(r.fingerprintSha256));
      const updated = [...fresh, ...trustedRoots];
      setTrustedRoots(updated);
      await saveTrustedRootCasAsync(updated);
      setSuccessMsg(
        fmt(fresh.length === 1 ? t.secSuccessRootCaAddedOne : t.secSuccessRootCaAddedMany, {
          count: fresh.length,
          subjectCn: added[0].subjectCommonName,
        })
      );
      if (sourceBytes) {
        const reVerified = await verifyPdfDigitalSignatures(sourceBytes, updated);
        setLocalVerifiedSigs(reVerified);
      }
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrParseRootCa, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTrustedRoot = async (id: string) => {
    const updated = trustedRoots.filter((r) => r.id !== id);
    setTrustedRoots(updated);
    await saveTrustedRootCasAsync(updated);
    if (sourceBytes) {
      const reVerified = await verifyPdfDigitalSignatures(sourceBytes, updated);
      setLocalVerifiedSigs(reVerified);
    }
  };

  const handleDeleteCert = async (id: string) => {
    const updated = certs.filter((c) => c.id !== id);
    setCerts(updated);
    await saveLocalCertificatesAsync(updated);
    if (selectedCertId === id) {
      setSelectedCertId(updated[0]?.id || '');
    }
  };

  const handleSignDocument = async (destination: 'workspace' | 'download') => {
    if (!sourceBytes) return;
    if (!activeCert) {
      setErrorMsg(t.secErrSelectCertFirst);
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const pos = SEAL_POSITIONS[sealPreset];
      const signOpts: DigitalSignOptions = {
        pageIndex: signPageIdx,
        xPercent: pos.xPercent,
        yPercent: pos.yPercent,
        widthPercent: pos.widthPercent,
        heightPercent: pos.heightPercent,
        reason: signReason.trim() || t.secFallbackSignReason,
        location: signLocation.trim() || t.secDefaultSignLocation,
        contactInfo: activeCert.email || '',
        visibleSeal,
        signatureProfile: sigProfile,
        tsaUrl: tsaUrl.trim() || undefined,
        visualSealStyle:
          sigProfile === 'pades-b' || activeCert.qcStatements?.hasQcCompliance
            ? 'government'
            : 'standard',
      };

      const signedBytes = await signPdfWithCertificate(sourceBytes, activeCert, signOpts);
      const outName = fileName.replace(/\.pdf$/i, '') + '-signed.pdf';

      if (destination === 'download') {
        triggerDownload(signedBytes, outName);
        const verified = await verifyPdfDigitalSignatures(signedBytes, trustedRoots);
        setLocalVerifiedSigs(verified);
        const msg = fmt(t.secSuccessSignedDownload, {
          profile: sigProfile.toUpperCase(),
          fileName: outName,
          size: formatBytes(signedBytes.byteLength),
        });
        setSuccessMsg(msg);
        onToast(msg);
      } else {
        await onApplySignedPdf(signedBytes, activeCert.commonName);
        const verified = await verifyPdfDigitalSignatures(signedBytes, trustedRoots);
        setLocalVerifiedSigs(verified);
        setSuccessMsg(
          fmt(t.secSuccessSignedWorkspace, {
            profile: sigProfile === 'pades-b' ? 'ETSI PAdES-B' : 'PKCS#7',
            commonName: activeCert.commonName,
          })
        );
      }
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrSignFailed, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handlePrepareHardwareTokenSession = async () => {
    if (!sourceBytes) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const pos = SEAL_POSITIONS[sealPreset];
      const session = await prepareExternalPdfSigningSession(sourceBytes, {
        pageIndex: signPageIdx,
        xPercent: pos.xPercent,
        yPercent: pos.yPercent,
        widthPercent: pos.widthPercent,
        heightPercent: pos.heightPercent,
        reason: signReason.trim() || t.secFallbackHwReason,
        location: signLocation.trim() || t.secDefaultSignLocation,
        contactInfo: '',
        visibleSeal,
        signatureProfile: sigProfile,
        signerLabel: hwSignerLabel,
        authorityLabel: hwAuthorityLabel,
      });
      setExternalSession(session);
      setSuccessMsg(t.secSuccessHwPrepared);
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrHwPrepareFailed, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  const handleInjectHardwareTokenP7s = async (
    file: File,
    destination: 'workspace' | 'download'
  ) => {
    if (!externalSession) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const cmsBytes = new Uint8Array(await file.arrayBuffer());
      const finalSignedPdf = finalizeExternalCmsSignature(externalSession, cmsBytes);
      const verified = await verifyPdfDigitalSignatures(finalSignedPdf, trustedRoots);
      setLocalVerifiedSigs(verified);
      const outName = fileName.replace(/\.pdf$/i, '') + '-qes-signed.pdf';

      if (destination === 'download') {
        triggerDownload(finalSignedPdf, outName);
      } else {
        await onApplySignedPdf(finalSignedPdf, verified[0]?.signerName || hwSignerLabel);
      }
      setExternalSession(null);
      const summaryText = verified[0]
        ? localizeVerificationSummary(verified[0], t, fmt)
        : t.secCmsVerifiedFallback;
      setSuccessMsg(
        fmt(t.secSuccessHwInjected, { fileName: outName, summary: summaryText })
      );
      onToast(t.secToastHwSigned);
    } catch (err) {
      setErrorMsg(localizeSecurityError(err, t.secErrHwInjectFailed, t, fmt));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="security-studio-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge security-accent">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h3>{t.secModalTitle}</h3>
              <span className="compress-sub">{t.secModalSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            title={t.secClose}
            aria-label={t.secClose}
          >
            <X size={18} />
          </button>
        </div>

        {/* 3-Tab Switcher */}
        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${tab === 'protect' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('protect');
            }}
          >
            <Lock size={15} />
            <span>{t.secTabProtect}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'unlock' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('unlock');
            }}
          >
            <LockOpen size={15} />
            <span>{t.secTabUnlock}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'certificates' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('certificates');
            }}
          >
            <Award size={15} />
            <span>{t.secTabCertificates}</span>
            {localVerifiedSigs.length > 0 && (
              <span className="mini-badge emerald">{localVerifiedSigs.length}</span>
            )}
          </button>
        </div>

        {errorMsg && (
          <div className="security-alert error">
            <ShieldAlert size={16} />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="security-alert success">
            <CheckCircle2 size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* ============================================================
            TAB 1: PASSWORD PROTECT & PERMISSIONS
           ============================================================ */}
        {tab === 'protect' && (
          <div className="security-tab-body">
            <div className="security-two-col">
              <div className="security-card">
                <div className="security-card-head">
                  <KeyRound size={16} className="emerald-icon" />
                  <div>
                    <h4>{t.secProtectCardPasswordsTitle}</h4>
                    <p>{t.secProtectCardPasswordsSub}</p>
                  </div>
                </div>

                <label className="ocr-field">
                  <span>{t.secUserPwdLabel}</span>
                  <div className="pwd-input-wrap">
                    <input
                      type={showUserPwd ? 'text' : 'password'}
                      value={userPassword}
                      onChange={(e) => setUserPassword(e.target.value)}
                      placeholder={t.secUserPwdPlaceholder}
                      className="text-input"
                    />
                    <button
                      type="button"
                      className="pwd-eye-btn"
                      onClick={() => setShowUserPwd((v) => !v)}
                      title={showUserPwd ? t.secHidePassword : t.secShowPassword}
                      aria-label={showUserPwd ? t.secHidePassword : t.secShowPassword}
                    >
                      {showUserPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </label>

                <label className="ocr-field">
                  <span>{t.secOwnerPwdLabel}</span>
                  <div className="pwd-input-wrap">
                    <input
                      type={showOwnerPwd ? 'text' : 'password'}
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder={t.secOwnerPwdPlaceholder}
                      className="text-input"
                    />
                    <button
                      type="button"
                      className="pwd-eye-btn"
                      onClick={() => setShowOwnerPwd((v) => !v)}
                      title={showOwnerPwd ? t.secHidePassword : t.secShowPassword}
                      aria-label={showOwnerPwd ? t.secHidePassword : t.secShowPassword}
                    >
                      {showOwnerPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </label>

                <div className="security-hint-note">{t.secProtectLocalNote}</div>
              </div>

              <div className="security-card">
                <div className="security-card-head">
                  <FileLock2 size={16} className="emerald-icon" />
                  <div>
                    <h4>{t.secProtectCardPermsTitle}</h4>
                    <p>{t.secProtectCardPermsSub}</p>
                  </div>
                </div>

                <div className="security-preset-strip">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => applyPermissionPreset('strict')}
                  >
                    {t.secPresetStrict}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => applyPermissionPreset('forms-print')}
                  >
                    {t.secPresetFormsPrint}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => applyPermissionPreset('all')}
                  >
                    {t.secPresetAllowAll}
                  </button>
                </div>

                <div className="perm-check-grid">
                  <label className="perm-check-item">
                    <input
                      type="checkbox"
                      checked={permissions.allowPrinting}
                      onChange={(e) =>
                        setPermissions((p) => ({ ...p, allowPrinting: e.target.checked }))
                      }
                    />
                    <span>{t.secPermPrint}</span>
                  </label>
                  <label className="perm-check-item">
                    <input
                      type="checkbox"
                      disabled={!permissions.allowPrinting}
                      checked={permissions.allowPrinting && permissions.allowHighResPrint}
                      onChange={(e) =>
                        setPermissions((p) => ({ ...p, allowHighResPrint: e.target.checked }))
                      }
                    />
                    <span>{t.secPermHighResPrint}</span>
                  </label>
                  <label className="perm-check-item">
                    <input
                      type="checkbox"
                      checked={permissions.allowCopying}
                      onChange={(e) =>
                        setPermissions((p) => ({ ...p, allowCopying: e.target.checked }))
                      }
                    />
                    <span>{t.secPermCopy}</span>
                  </label>
                  <label className="perm-check-item">
                    <input
                      type="checkbox"
                      checked={permissions.allowModifying}
                      onChange={(e) =>
                        setPermissions((p) => ({ ...p, allowModifying: e.target.checked }))
                      }
                    />
                    <span>{t.secPermModify}</span>
                  </label>
                  <label className="perm-check-item">
                    <input
                      type="checkbox"
                      checked={permissions.allowAnnotatingAndForms}
                      onChange={(e) =>
                        setPermissions((p) => ({
                          ...p,
                          allowAnnotatingAndForms: e.target.checked,
                        }))
                      }
                    />
                    <span>{t.secPermAnnotateForms}</span>
                  </label>
                  <label className="perm-check-item">
                    <input
                      type="checkbox"
                      checked={permissions.allowPageAssembly}
                      onChange={(e) =>
                        setPermissions((p) => ({ ...p, allowPageAssembly: e.target.checked }))
                      }
                    />
                    <span>{t.secPermPageAssembly}</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="security-footer-bar">
              <span className="security-footer-meta">
                {t.secActiveDocumentPrefix} <strong>{fileName}</strong>
                {sourceBytes ? ` (${formatBytes(sourceBytes.byteLength)})` : ''}
              </span>
              <div className="security-footer-btns">
                <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                  {t.secClose}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!sourceBytes || busy}
                  onClick={handleEncryptAndDownload}
                >
                  <Lock size={15} />
                  <span>{busy ? t.secEncryptingBusy : t.secEncryptDownloadBtn}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: UNLOCK ENCRYPTED PDF
           ============================================================ */}
        {tab === 'unlock' && (
          <div className="security-tab-body">
            <input
              ref={unlockFileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleChooseLockedFile(f);
                e.target.value = '';
              }}
            />

            <div className="security-card">
              <div className="security-card-head">
                <FileKey2 size={16} className="emerald-icon" />
                <div>
                  <h4>{t.secUnlockCardTitle}</h4>
                  <p>{t.secUnlockCardSub}</p>
                </div>
              </div>

              <div className="unlock-dropzone-row">
                <div className="unlock-selected-box">
                  {unlockTargetBytes ? (
                    <>
                      <FileLock2 size={18} className="amber-icon" />
                      <div>
                        <strong>{unlockTargetName}</strong>
                        <span className="unlock-sub">
                          {fmt(t.secUnlockExternalSelected, {
                            size: formatBytes(unlockTargetBytes.byteLength),
                          })}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <FileCheck2 size={18} className="emerald-icon" />
                      <div>
                        <strong>{fileName}</strong>
                        <span className="unlock-sub">
                          {currentDocEncrypted
                            ? t.secUnlockActiveEncrypted
                            : t.secUnlockActiveDefault}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => unlockFileInputRef.current?.click()}
                >
                  <FileUp size={15} />
                  <span>{t.secChooseLockedPdfBtn}</span>
                </button>
              </div>

              <label className="ocr-field" style={{ maxWidth: 480 }}>
                <span>{t.secUnlockPwdLabel}</span>
                <div className="pwd-input-wrap">
                  <input
                    type={showUnlockPwd ? 'text' : 'password'}
                    value={unlockPassword}
                    onChange={(e) => setUnlockPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleUnlockAction('workspace');
                    }}
                    placeholder={t.secUnlockPwdPlaceholder}
                    className="text-input"
                  />
                  <button
                    type="button"
                    className="pwd-eye-btn"
                    onClick={() => setShowUnlockPwd((v) => !v)}
                    title={showUnlockPwd ? t.secHidePassword : t.secShowPassword}
                    aria-label={showUnlockPwd ? t.secHidePassword : t.secShowPassword}
                  >
                    {showUnlockPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </label>
            </div>

            <div className="security-footer-bar">
              <span className="security-footer-meta">{t.secUnlockFooterMeta}</span>
              <div className="security-footer-btns">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy || (!unlockTargetBytes && !sourceBytes)}
                  onClick={() => handleUnlockAction('download')}
                >
                  <Download size={15} />
                  <span>{t.secUnlockDownloadBtn}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy || (!unlockTargetBytes && !sourceBytes)}
                  onClick={() => handleUnlockAction('workspace')}
                >
                  <LockOpen size={15} />
                  <span>{busy ? t.secDecrypting : t.secUnlockOpenEditorBtn}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: X.509, GOVERNMENT .P12/.PFX, eIDAS PAdES & SMART-CARD SIGNING
           ============================================================ */}
        {tab === 'certificates' && (
          <div className="security-tab-body">
            <input
              ref={pemImportInputRef}
              type="file"
              accept=".pem,.crt,.key,text/plain"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportPemFile(f);
                e.target.value = '';
              }}
            />
            <input
              ref={p12ImportInputRef}
              type="file"
              accept=".p12,.pfx,application/x-pkcs12"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleChooseP12File(f);
                e.target.value = '';
              }}
            />
            <input
              ref={rootCaImportInputRef}
              type="file"
              accept=".cer,.crt,.pem,.der"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportTrustedRootFile(f);
                e.target.value = '';
              }}
            />
            <input
              ref={externalP7sInputRef}
              type="file"
              accept=".p7s,.sig,.der,.pem,.cms"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleInjectHardwareTokenP7s(f, 'workspace');
                e.target.value = '';
              }}
            />

            {/* Existing Cryptographic Signatures Verifier (Full ASN.1 DER CMS + eIDAS qcStatements + Gov Root CA) */}
            {localVerifiedSigs.length > 0 && (() => {
              const hasTampered = localVerifiedSigs.some(
                (s) => s.verificationStatus === 'tampered' || s.verificationStatus === 'unparseable'
              );
              const hasIncremental = localVerifiedSigs.some(
                (s) => s.verificationStatus === 'valid-with-incremental-updates'
              );
              const bannerCount = fmt(
                localVerifiedSigs.length === 1
                  ? t.secSigBannerCountOne
                  : t.secSigBannerCountMany,
                { count: localVerifiedSigs.length }
              );
              const bannerStatus = hasTampered
                ? t.secSigBannerTampered
                : hasIncremental
                  ? t.secSigBannerIncremental
                  : t.secSigBannerVerified;
              return (
                <div
                  className={`verified-sigs-banner ${
                    hasTampered ? 'tampered' : hasIncremental ? 'incremental' : ''
                  }`}
                >
                  <div className="verified-sigs-title">
                    {hasTampered ? (
                      <ShieldAlert size={16} className="danger-icon" />
                    ) : (
                      <ShieldCheck size={16} className="emerald-icon" />
                    )}
                    <strong>
                      {bannerCount} — {bannerStatus}
                    </strong>
                  </div>
                  <div className="verified-sigs-list">
                    {localVerifiedSigs.map((sig, idx) => {
                      const pillClass =
                        sig.verificationStatus === 'valid'
                          ? 'valid'
                          : sig.verificationStatus === 'valid-with-incremental-updates'
                            ? 'modified'
                            : 'tampered';
                      const pillLabel =
                        sig.verificationStatus === 'valid'
                          ? sig.trustStatus === 'qes-qualified'
                            ? t.secPillQesVerified
                            : sig.trustStatus === 'gov-ca-verified'
                              ? t.secPillGovCaVerified
                              : t.secPillCryptoVerified
                          : sig.verificationStatus === 'valid-with-incremental-updates'
                            ? t.secPillValidModifiedAfter
                            : sig.verificationStatus === 'tampered'
                              ? t.secPillTamperedInvalid
                              : t.secPillUnparseableCms;
                      const trustLabel =
                        sig.trustStatus === 'qes-qualified'
                          ? fmt(t.secTrustQesQualified, {
                              root: sig.matchedTrustedRootLabel || t.secTrustFallbackTrustedCa,
                            })
                          : sig.trustStatus === 'gov-ca-verified'
                            ? fmt(t.secTrustGovCaVerified, {
                                root: sig.matchedTrustedRootLabel || t.secTrustFallbackGovCa,
                              })
                            : sig.trustStatus === 'local-trusted'
                              ? t.secTrustLocalTrusted
                              : sig.trustStatus === 'ca-chain-verified'
                                ? fmt(t.secTrustCaChainVerified, {
                                    count: sig.certificateChainCount,
                                  })
                                : sig.trustStatus === 'self-signed'
                                  ? t.secTrustSelfSigned
                                  : t.secTrustExternalIssuer;
                      const displaySigner =
                        sig.signerName === 'Embedded X.509 Signer'
                          ? t.secFallbackEmbeddedSigner
                          : sig.signerName;
                      const displayReason =
                        sig.reason === 'Signed Document' ? t.secFallbackSignedDoc : sig.reason;
                      const displayDigestAlg = localizeDigestAlg(sig.digestAlgorithm, t);
                      const displaySigAlg = localizeSigAlg(sig.signatureAlgorithm, t, fmt);

                      return (
                        <div key={idx} className={`verified-sig-card ${pillClass}`}>
                          <div className="verified-sig-row-top">
                            <div>
                              <strong>{displaySigner}</strong> — <span>{displayReason}</span>
                              {sig.location ? ` (${sig.location})` : ''}
                              <div className="verified-sig-tech">
                                {localizeVerificationSummary(sig, t, fmt)}
                              </div>
                            </div>
                            <span className={`sig-integrity-pill ${pillClass}`}>{pillLabel}</span>
                          </div>

                          <div className="verified-sig-chips">
                            <span className="sig-crypto-chip info">
                              {sig.padesLevel || 'PKCS#7'}
                            </span>
                            <span
                              className={`sig-crypto-chip ${
                                sig.documentDigestMatches ? 'pass' : 'fail'
                              }`}
                            >
                              {sig.documentDigestMatches ? '✓' : '✕'}{' '}
                              {fmt(t.secChipDigest, { alg: displayDigestAlg })}
                            </span>
                            <span
                              className={`sig-crypto-chip ${
                                sig.cryptographicSignatureValid ? 'pass' : 'fail'
                              }`}
                            >
                              {sig.cryptographicSignatureValid ? '✓' : '✕'} {displaySigAlg}
                            </span>
                            {sig.certificate && (
                              <span className="sig-crypto-chip info">
                                {localizePubKeyAlg(sig.certificate.publicKeyAlgorithm, t)}
                              </span>
                            )}
                            <span
                              className={`sig-crypto-chip ${
                                sig.trustStatus === 'qes-qualified' ||
                                sig.trustStatus === 'gov-ca-verified' ||
                                sig.trustStatus === 'local-trusted' ||
                                sig.trustStatus === 'ca-chain-verified'
                                  ? 'pass'
                                  : 'info'
                              }`}
                            >
                              {trustLabel}
                            </span>
                            {sig.hasSigningCertificateV2 && (
                              <span className="sig-crypto-chip pass">✓ signingCertV2</span>
                            )}
                            {sig.certificate?.qcStatements?.hasQcCompliance && (
                              <span className="sig-crypto-chip pass">
                                ✓ eIDAS {sig.certificate.qcStatements.qcType === 'qseal' ? 'QSeal' : 'QES'}
                                {sig.certificate.qcStatements.hasQcSscd ? ' · QSCD' : ''}
                              </span>
                            )}
                            {sig.governmentAuthorityHint && (
                              <span className="sig-crypto-chip info">
                                {localizeGovAuthorityHint(sig.governmentAuthorityHint, t)}
                              </span>
                            )}
                            {sig.hasTimestampToken && (
                              <span className="sig-crypto-chip pass">✓ RFC 3161 TSA</span>
                            )}
                            {sig.certificate?.isExpired && (
                              <span className="sig-crypto-chip warn">{t.secChipCertExpired}</span>
                            )}
                          </div>

                          <details className="verified-sig-details">
                            <summary>{t.secAuditSummaryToggle}</summary>
                            <div className="verified-sig-audit-grid">
                              {sig.certificate && (
                                <>
                                  <div>
                                    <span className="audit-k">{t.secAuditSubjectDn}</span>
                                    <code>{sig.certificate.subjectDistinguishedName}</code>
                                  </div>
                                  <div>
                                    <span className="audit-k">{t.secAuditIssuerDn}</span>
                                    <code>{sig.certificate.issuerDistinguishedName}</code>
                                  </div>
                                  <div>
                                    <span className="audit-k">{t.secAuditSerialValidity}</span>
                                    <code>
                                      {sig.certificate.serialHex} ({sig.certificate.validFromIso} →{' '}
                                      {sig.certificate.validToIso})
                                    </code>
                                  </div>
                                  <div>
                                    <span className="audit-k">{t.secAuditCertFingerprint}</span>
                                    <code className="mono-wrap">
                                      {sig.certificate.fingerprintSha256}
                                    </code>
                                  </div>
                                  {sig.certificate.keyUsageLabels &&
                                    sig.certificate.keyUsageLabels.length > 0 && (
                                      <div>
                                        <span className="audit-k">{t.secAuditKeyUsageEku}</span>
                                        <code>
                                          {[
                                            ...sig.certificate.keyUsageLabels,
                                            ...(sig.certificate.extendedKeyUsageLabels || []),
                                          ]
                                            .map((lbl) => localizeCertUsageLabel(lbl, t))
                                            .join(' · ')}
                                        </code>
                                      </div>
                                    )}
                                </>
                              )}
                              <div>
                                <span className="audit-k">{t.secAuditSubFilterTime}</span>
                                <code>
                                  /{sig.subFilter}
                                  {sig.cmsSigningTimeIso ? ` · ${sig.cmsSigningTimeIso}` : ''}
                                </code>
                              </div>
                              <div>
                                <span className="audit-k">
                                  {fmt(t.secAuditComputedDigest, { alg: displayDigestAlg })}
                                </span>
                                <code className="mono-wrap">
                                  {sig.computedDigestHex ||
                                    (sig.digestHexPreview === 'Invalid Range'
                                      ? t.secInvalidRange
                                      : sig.digestHexPreview)}
                                </code>
                              </div>
                              {sig.signedDigestHex && (
                                <div>
                                  <span className="audit-k">{t.secAuditSignedMsgDigest}</span>
                                  <code className="mono-wrap">{sig.signedDigestHex}</code>
                                </div>
                              )}
                            </div>
                            <ul className="verified-sig-checks-list">
                              {sig.verificationChecks.map((chk, cIdx) => (
                                <li
                                  key={cIdx}
                                  className={
                                    chk.startsWith('PASS:')
                                      ? 'chk-pass'
                                      : chk.startsWith('FAIL:')
                                        ? 'chk-fail'
                                        : 'chk-note'
                                  }
                                >
                                  {localizeVerificationCheck(chk, t, fmt)}
                                </li>
                              ))}
                            </ul>
                          </details>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {vaultLocked ? (
              <form className="security-card vault-unlock-inline" onSubmit={handleUnlockKeystoreInModal}>
                <div className="security-card-head">
                  <Lock size={17} className="accent-icon" />
                  <div>
                    <h4>{t.secVaultLockedTitle}</h4>
                    <p>{t.secVaultLockedDesc}</p>
                  </div>
                </div>
                <div className="unlock-inline-row">
                  <input
                    type="password"
                    className="text-input"
                    value={vaultUnlockPwd}
                    onChange={(e) => setVaultUnlockPwd(e.target.value)}
                    placeholder={t.secVaultPwdPlaceholder}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={busy || !vaultUnlockPwd}
                  >
                    <LockOpen size={14} /> {busy ? t.secDecrypting : t.secUnlockKeystoreBtn}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="security-two-col">
                  {/* Left Column: Encrypted X.509 & Government .P12/.PFX Keystore */}
                  <div className="security-card">
                    <div className="security-card-head-between">
                      <div className="security-card-head">
                        <Award size={16} className="emerald-icon" />
                        <div>
                          <h4>{t.secKeystoreTitle}</h4>
                          <p>{t.secKeystoreSub}</p>
                        </div>
                      </div>
                      <div className="cert-head-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => p12ImportInputRef.current?.click()}
                          title={t.secImportP12Title}
                        >
                          <Landmark size={13} />
                          <span>{t.secImportP12Btn}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => pemImportInputRef.current?.click()}
                          title={t.secImportPemTitle}
                        >
                          <Upload size={13} />
                          <span>.PEM</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          onClick={() => setShowNewCertForm((v) => !v)}
                        >
                          <Plus size={13} />
                          <span>{t.secNewCertBtn}</span>
                        </button>
                      </div>
                    </div>

                    {/* Password Prompt for Imported .P12 / .PFX or Encrypted .PEM */}
                    {pendingP12File && (
                      <form
                        className="new-cert-form"
                        onSubmit={handleCompleteProtectedKeyImport}
                      >
                        <div className="cert-import-banner">
                          <KeyRound size={14} className="accent-icon" />
                          <span>
                            {fmt(t.secDecryptFileBanner, {
                              fileName: pendingP12File.name,
                              format: pendingP12File.isPem
                                ? t.secFormatEncryptedPem
                                : t.secFormatPkcs12,
                            })}
                          </span>
                        </div>
                        <div className="unlock-inline-row">
                          <input
                            type="password"
                            className="text-input"
                            value={importKeyPassword}
                            onChange={(e) => setImportKeyPassword(e.target.value)}
                            placeholder={t.secContainerPwdPlaceholder}
                            autoFocus
                          />
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => {
                              setPendingP12File(null);
                              setImportKeyPassword('');
                            }}
                          >
                            {t.secCancelBtn}
                          </button>
                          <button type="submit" className="btn btn-primary btn-xs" disabled={busy}>
                            {busy ? t.secDecrypting : t.secDecryptSaveBtn}
                          </button>
                        </div>
                      </form>
                    )}

                    {showNewCertForm && (
                      <div className="new-cert-form">
                        <div className="cert-form-grid">
                          <label className="ocr-field">
                            <span>{t.secFieldCnLabel}</span>
                            <input
                              type="text"
                              value={newCn}
                              onChange={(e) => setNewCn(e.target.value)}
                              placeholder={t.secFieldCnPlaceholder}
                              className="text-input"
                            />
                          </label>
                          <label className="ocr-field">
                            <span>{t.secFieldOrgLabel}</span>
                            <input
                              type="text"
                              value={newOrg}
                              onChange={(e) => setNewOrg(e.target.value)}
                              placeholder={t.secFieldOrgPlaceholder}
                              className="text-input"
                            />
                          </label>
                          <label className="ocr-field">
                            <span>{t.secFieldEmailLabel}</span>
                            <input
                              type="email"
                              value={newEmail}
                              onChange={(e) => setNewEmail(e.target.value)}
                              placeholder={t.secFieldEmailPlaceholder}
                              className="text-input"
                            />
                          </label>
                          <label className="ocr-field">
                            <span>{t.secFieldCountryAlgLabel}</span>
                            <div className="cert-inline-pair">
                              <input
                                type="text"
                                maxLength={2}
                                value={newCountry}
                                onChange={(e) => setNewCountry(e.target.value.toUpperCase())}
                                placeholder="DE"
                                className="text-input"
                                style={{ width: 54 }}
                              />
                              <select
                                value={newKeyAlg}
                                onChange={(e) =>
                                  setNewKeyAlg(e.target.value as SignatureKeyAlgorithm)
                                }
                                className="select-input"
                              >
                                <option value="RSA">RSA-2048</option>
                                <option value="ECDSA-P256">ECDSA P-256</option>
                                <option value="ECDSA-P384">ECDSA P-384</option>
                              </select>
                            </div>
                          </label>
                        </div>
                        <div className="new-cert-btns">
                          {certs.length > 0 && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => setShowNewCertForm(false)}
                            >
                              {t.secCancelBtn}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-primary btn-xs"
                            disabled={busy}
                            onClick={handleGenerateCertificate}
                          >
                            <KeyRound size={13} />
                            <span>
                              {busy
                                ? t.secGeneratingKey
                                : fmt(t.secGenerateCertBtn, { alg: newKeyAlg })}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {certs.length === 0 ? (
                      <div className="security-empty-note">{t.secCertListEmpty}</div>
                    ) : (
                      <div className="cert-list">
                        {certs.map((c) => {
                          const active = c.id === selectedCertId;
                          return (
                            <div
                              key={c.id}
                              className={`cert-item-card ${active ? 'active' : ''}`}
                              onClick={() => setSelectedCertId(c.id)}
                            >
                              <div className="cert-item-main">
                                <div className="cert-item-top">
                                  <strong>{c.commonName}</strong>
                                  <span className="cert-org-tag">
                                    {localizeCertOrganization(c.organization, t)}
                                  </span>
                                </div>
                                <div className="cert-mini-tags">
                                  <span className="cert-meta-chip">
                                    {c.keyAlgorithm || 'RSA'}
                                  </span>
                                  {c.sourceFormat === 'pkcs12' && (
                                    <span className="cert-meta-chip accent">PKCS#12</span>
                                  )}
                                  {c.qcStatements?.hasQcCompliance && (
                                    <span className="cert-meta-chip mint">
                                      eIDAS {c.qcStatements.qcType === 'qseal' ? 'QSeal' : 'QES'}
                                    </span>
                                  )}
                                  {c.caChainDerBase64 && c.caChainDerBase64.length > 0 && (
                                    <span className="cert-meta-chip">
                                      {fmt(t.secCertChainChip, {
                                        count: c.caChainDerBase64.length + 1,
                                      })}
                                    </span>
                                  )}
                                </div>
                                {c.issuerCommonName && c.issuerCommonName !== c.commonName && (
                                  <span className="cert-fp-line">
                                    {fmt(t.secCertIssuerCa, { issuer: c.issuerCommonName })}
                                  </span>
                                )}
                                <span className="cert-fp-line">
                                  SHA-256: {c.fingerprintSha256} · {c.validFromIso} →{' '}
                                  {c.validToIso === 'Certificate Validity'
                                    ? t.secCertValidityFallback
                                    : c.validToIso}
                                </span>
                                {p12ExportCertId === c.id && (
                                  <div
                                    className="unlock-inline-row"
                                    style={{ marginTop: 6 }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      type="password"
                                      className="text-input"
                                      value={p12ExportPwd}
                                      onChange={(e) => setP12ExportPwd(e.target.value)}
                                      placeholder={t.secExportP12PwdPlaceholder}
                                    />
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-xs"
                                      disabled={busy || p12ExportPwd.length < 4}
                                      onClick={() => void handleExportPkcs12(c)}
                                    >
                                      {t.secSaveP12Btn}
                                    </button>
                                  </div>
                                )}
                              </div>
                              <div
                                className="cert-item-actions"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  onClick={() =>
                                    setP12ExportCertId((cur) => (cur === c.id ? null : c.id))
                                  }
                                  title={t.secExportP12Title}
                                >
                                  .P12
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  onClick={() => handleExportPem(c)}
                                  title={t.secExportPemTitle}
                                >
                                  .PEM
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-icon"
                                  onClick={() => void handleDeleteCert(c.id)}
                                  title={t.secDeleteIdentityTitle}
                                  aria-label={t.secDeleteIdentityTitle}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right Column: PAdES-B / PKCS#7 Signing OR Hardware Smart-Card / USB e-İmza */}
                  <div className="security-card">
                    <div className="signing-mode-bar">
                      <button
                        type="button"
                        className={`signing-mode-btn ${signingMode === 'certificate' ? 'active' : ''}`}
                        onClick={() => setSigningMode('certificate')}
                      >
                        <ShieldCheck size={14} />
                        <span>{t.secModeCertSign}</span>
                      </button>
                      <button
                        type="button"
                        className={`signing-mode-btn ${signingMode === 'hardware-token' ? 'active' : ''}`}
                        onClick={() => setSigningMode('hardware-token')}
                      >
                        <Cpu size={14} />
                        <span>{t.secModeHardwareToken}</span>
                      </button>
                    </div>

                    <div className="cert-form-grid">
                      <label className="ocr-field">
                        <span>{t.secSigStandardLabel}</span>
                        <select
                          value={sigProfile}
                          onChange={(e) => setSigProfile(e.target.value as PdfSignatureProfile)}
                          className="select-input"
                        >
                          <option value="pades-b">{t.secSigStdPadesOpt}</option>
                          <option value="pkcs7">{t.secSigStdPkcs7Opt}</option>
                        </select>
                      </label>

                      <label className="ocr-field">
                        <span>{t.secPageSealPosLabel}</span>
                        <div className="cert-inline-pair">
                          <select
                            value={signPageIdx}
                            onChange={(e) => setSignPageIdx(Number(e.target.value))}
                            className="select-input"
                          >
                            {Array.from({ length: Math.max(1, pageCount) }, (_, idx) => (
                              <option key={idx} value={idx}>
                                {fmt(t.secPageShortOpt, { page: idx + 1 })}
                              </option>
                            ))}
                          </select>
                          <select
                            value={sealPreset}
                            disabled={!visibleSeal}
                            onChange={(e) => setSealPreset(e.target.value as SealCornerPreset)}
                            className="select-input"
                          >
                            <option value="bottom-right">{t.secSealPosBottomRight}</option>
                            <option value="bottom-left">{t.secSealPosBottomLeft}</option>
                            <option value="top-right">{t.secSealPosTopRight}</option>
                          </select>
                        </div>
                      </label>
                    </div>

                    <div className="cert-form-grid">
                      <label className="ocr-field">
                        <span>{t.secSignReasonLabel}</span>
                        <input
                          type="text"
                          value={signReason}
                          onChange={(e) => setSignReason(e.target.value)}
                          placeholder={t.secSignReasonPlaceholder}
                          className="text-input"
                        />
                      </label>
                      <label className="ocr-field">
                        <span>{t.secSignLocationLabel}</span>
                        <input
                          type="text"
                          value={signLocation}
                          onChange={(e) => setSignLocation(e.target.value)}
                          placeholder={t.secSignLocationPlaceholder}
                          className="text-input"
                        />
                      </label>
                    </div>

                    {signingMode === 'certificate' ? (
                      <>
                        <label className="ocr-field">
                          <span>{t.secTsaUrlLabel}</span>
                          <input
                            type="url"
                            value={tsaUrl}
                            onChange={(e) => setTsaUrl(e.target.value)}
                            placeholder={t.secTsaUrlPlaceholder}
                            className="text-input"
                          />
                        </label>

                        <label className="perm-check-item" style={{ marginTop: 2 }}>
                          <input
                            type="checkbox"
                            checked={visibleSeal}
                            onChange={(e) => setVisibleSeal(e.target.checked)}
                          />
                          <span>{t.secVisibleSealLabel}</span>
                        </label>

                        {activeCert && visibleSeal && (
                          <div className="seal-live-preview">
                            <div className="seal-preview-badge">
                              {activeCert.qcStatements?.hasQcCompliance
                                ? t.secSealBadgeQes
                                : sigProfile === 'pades-b'
                                  ? t.secSealBadgePades
                                  : t.secSealBadgePkcs7}
                            </div>
                            <strong>
                              {fmt(t.secSealPreviewSigner, { name: activeCert.commonName })}
                            </strong>
                            <span>
                              {activeCert.issuerCommonName
                                ? fmt(t.secSealPreviewCa, { ca: activeCert.issuerCommonName })
                                : fmt(t.secSealPreviewReason, {
                                    reason: signReason || t.secFallbackSignReason,
                                  })}
                            </span>
                            <span className="seal-preview-fp">
                              {fmt(t.secSealPreviewFp, { fp: activeCert.fingerprintSha256 })}
                            </span>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="hw-token-box">
                        <p className="hw-token-desc">{t.secHwTokenDesc}</p>
                        <div className="cert-form-grid">
                          <label className="ocr-field">
                            <span>{t.secHwCardholderLabel}</span>
                            <input
                              type="text"
                              className="text-input"
                              value={hwSignerLabel}
                              onChange={(e) => setHwSignerLabel(e.target.value)}
                            />
                          </label>
                          <label className="ocr-field">
                            <span>{t.secHwAuthorityLabel}</span>
                            <input
                              type="text"
                              className="text-input"
                              value={hwAuthorityLabel}
                              onChange={(e) => setHwAuthorityLabel(e.target.value)}
                            />
                          </label>
                        </div>

                        {!externalSession ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={!sourceBytes || busy}
                            onClick={handlePrepareHardwareTokenSession}
                          >
                            <Cpu size={14} />
                            <span>{t.secHwStep1Btn}</span>
                          </button>
                        ) : (
                          <div className="hw-session-ready">
                            <div className="hw-digest-row">
                              <span>{t.secHwDigestLabel}</span>
                              <code>{externalSession.sha256DigestHex.slice(0, 32)}…</code>
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(externalSession.sha256DigestHex);
                                  onToast(t.secHwDigestCopiedToast);
                                }}
                              >
                                <Copy size={12} /> {t.secCopyBtn}
                              </button>
                            </div>
                            <div className="hw-step-btns">
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                onClick={() =>
                                  triggerDownload(
                                    externalSession.signedRangeBytes,
                                    fileName.replace(/\.pdf$/i, '') + '.byterange.bin',
                                    'application/octet-stream'
                                  )
                                }
                              >
                                <Download size={12} /> {t.secHwDownloadRangeBtn}
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary btn-xs"
                                disabled={busy}
                                onClick={() => externalP7sInputRef.current?.click()}
                              >
                                <Upload size={12} /> {t.secHwStep2Btn}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => setExternalSession(null)}
                              >
                                {t.secResetBtn}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Government & eIDAS Trusted Root CA Store + All Examples */}
                <div className="security-card gov-roots-panel">
                  <div className="security-card-head-between">
                    <div className="security-card-head">
                      <Globe size={16} className="accent-icon" />
                      <div>
                        <h4>{fmt(t.secRootsTitle, { count: trustedRoots.length })}</h4>
                        <p>{t.secRootsDesc}</p>
                      </div>
                    </div>
                    <div className="cert-head-actions">
                      <select
                        value={rootImportRegion}
                        onChange={(e) => setRootImportRegion(e.target.value)}
                        className="select-input"
                        style={{ height: 28, fontSize: 11.5 }}
                        title={t.secRootRegionTitle}
                        aria-label={t.secRootRegionTitle}
                      >
                        <option value="TR">{t.secRegionTr}</option>
                        <option value="DE">{t.secRegionDe}</option>
                        <option value="EU">{t.secRegionEu}</option>
                        <option value="US">{t.secRegionUs}</option>
                        <option value="UK">{t.secRegionUk}</option>
                        <option value="FR">FR · ANSSI</option>
                        <option value="CH">{t.secRegionCh}</option>
                        <option value="GLOBAL">{t.secRegionGlobal}</option>
                      </select>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => rootCaImportInputRef.current?.click()}
                      >
                        <Upload size={13} />
                        <span>{t.secImportRootCaBtn}</span>
                      </button>
                    </div>
                  </div>

                  {trustedRoots.length > 0 && (
                    <div className="trusted-roots-list">
                      {trustedRoots.map((root) => (
                        <div key={root.id} className="trusted-root-row">
                          <span className="cert-meta-chip accent">{root.regionCode}</span>
                          <div className="trusted-root-meta">
                            <strong>{root.label}</strong>
                            <span>
                              {fmt(t.secRootMetaLine, {
                                org: root.organization,
                                fp: root.fingerprintSha256.slice(0, 29),
                              })}
                              {root.authorityCategory === 'sandbox-test'
                                ? ` · ${t.secRootSandboxTag}`
                                : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => void handleDeleteTrustedRoot(root.id)}
                            title={t.secRemoveRootCaTitle}
                            aria-label={t.secRemoveRootCaTitle}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Supported Government & QES Examples (All Regions + 1-Click Offline Sandbox Test) */}
                  <div className="gov-examples-grid">
                    {GOVERNMENT_AUTHORITY_CATALOG.map((ex) => {
                      const copy = getGovCatalogCopy(ex, t);
                      return (
                        <div key={ex.id} className="gov-example-card">
                          <div className="gov-example-top">
                            <span className="cert-meta-chip accent">{ex.regionCode}</span>
                            <strong>{copy.title}</strong>
                          </div>
                          <span className="gov-example-law">{copy.law}</span>
                          <span className="gov-example-detail">{copy.authorities}</span>
                          <span className="gov-example-fmt">{copy.format}</span>
                          {ex.sandboxPresetId && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs gov-sandbox-btn"
                              disabled={busy}
                              onClick={() => void handleGenerateGovSandboxPreset(ex.sandboxPresetId!)}
                              title={t.secSandboxBtnTitle}
                            >
                              <KeyRound size={12} /> {t.secCreateSandboxChainBtn}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <div className="security-footer-bar">
              <span className="security-footer-meta">
                {signingMode === 'hardware-token'
                  ? t.secFooterHwMode
                  : activeCert
                    ? fmt(t.secFooterSigningAs, {
                        profile: sigProfile === 'pades-b' ? 'ETSI PAdES-B' : 'PKCS#7',
                        name: activeCert.commonName,
                        alg: activeCert.keyAlgorithm || 'RSA',
                      })
                    : t.secFooterNoCert}
              </span>
              {signingMode === 'certificate' && !vaultLocked && (
                <div className="security-footer-btns">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!sourceBytes || !activeCert || busy}
                    onClick={() => handleSignDocument('workspace')}
                    title={t.secSignWorkspaceTitle}
                  >
                    <ShieldCheck size={15} />
                    <span>{t.secSignWorkspaceBtn}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!sourceBytes || !activeCert || busy}
                    onClick={() => handleSignDocument('download')}
                    title={t.secSignDownloadTitle}
                  >
                    <Download size={15} />
                    <span>{busy ? t.secSigningPdf : t.secSignDownloadBtn}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * Compact Password Prompt Modal when Opening a Password-Locked PDF File
 * ========================================================================== */
interface PasswordUnlockPromptModalProps {
  lockedFile: { name: string; bytes: Uint8Array } | null;
  onCancel: () => void;
  onUnlocked: (bytes: Uint8Array, fileName: string, methodLabel: string) => void;
}

export const PasswordUnlockPromptModal: React.FC<PasswordUnlockPromptModalProps> = ({
  lockedFile,
  onCancel,
  onUnlocked,
}) => {
  const { t } = useUiPreferences();
  const [password, setPassword] = useState<string>('');
  const [showPwd, setShowPwd] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    setPassword('');
    setError('');
    setBusy(false);
  }, [lockedFile]);

  if (!lockedFile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError(t.secUnlockPromptEmptyErr);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { bytes, method } = await unlockEncryptedPdfBytes(lockedFile.bytes, password);
      const methodLabel =
        method === 'lossless-stream' ? t.secMethodLosslessShort : t.secMethodAesShort;
      onUnlocked(bytes, lockedFile.name, methodLabel);
    } catch {
      setError(t.secUnlockPromptWrongErr);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <form
        className="pwd-prompt-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge security-accent">
              <Lock size={18} />
            </div>
            <div>
              <h3>{t.secUnlockPromptTitle}</h3>
              <span className="compress-sub">{lockedFile.name}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onCancel}
            title={t.secClose}
            aria-label={t.secClose}
          >
            <X size={18} />
          </button>
        </div>

        <p className="pwd-prompt-desc">{t.secUnlockPromptDesc}</p>

        {error && (
          <div className="security-alert error">
            <ShieldAlert size={15} />
            <span>{error}</span>
          </div>
        )}

        <div className="pwd-input-wrap">
          <input
            type={showPwd ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t.secUnlockPromptPwdPlaceholder}
            className="text-input"
            autoFocus
          />
          <button
            type="button"
            className="pwd-eye-btn"
            onClick={() => setShowPwd((v) => !v)}
            title={showPwd ? t.secHidePassword : t.secShowPassword}
            aria-label={showPwd ? t.secHidePassword : t.secShowPassword}
          >
            {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>

        <div className="security-footer-btns" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
            {t.secCancelBtn}
          </button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            <LockOpen size={15} />
            <span>{busy ? t.secDecrypting : t.secUnlockOpenPdfBtn}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
