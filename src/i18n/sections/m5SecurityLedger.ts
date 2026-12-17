export interface M5Dictionary {
  // M5A: Security Studio & Password Unlock Modal (sec*)
  secClose: string;
  secCancelBtn: string;
  secDecrypting: string;
  secShowPassword: string;
  secHidePassword: string;
  secUnknown: string;
  secResetBtn: string;
  secCopyBtn: string;

  // Defaults & Fallbacks
  secDefaultOrg: string;
  secDefaultSelfCertifiedOrg: string;
  secOrgImportedX509: string;
  secDefaultSignReason: string;
  secFallbackSignReason: string;
  secFallbackHwReason: string;
  secDefaultSignLocation: string;
  secDefaultHwSigner: string;
  secDefaultHwAuthority: string;

  // Modal Header & Tabs
  secModalTitle: string;
  secModalSubtitle: string;
  secTabProtect: string;
  secTabUnlock: string;
  secTabCertificates: string;

  // Tab 1: Password Protect & Permissions
  secProtectCardPasswordsTitle: string;
  secProtectCardPasswordsSub: string;
  secUserPwdLabel: string;
  secUserPwdPlaceholder: string;
  secOwnerPwdLabel: string;
  secOwnerPwdPlaceholder: string;
  secProtectLocalNote: string;
  secProtectCardPermsTitle: string;
  secProtectCardPermsSub: string;
  secPresetStrict: string;
  secPresetFormsPrint: string;
  secPresetAllowAll: string;
  secPermPrint: string;
  secPermHighResPrint: string;
  secPermCopy: string;
  secPermModify: string;
  secPermAnnotateForms: string;
  secPermPageAssembly: string;
  secActiveDocumentPrefix: string;
  secEncryptingBusy: string;
  secEncryptDownloadBtn: string;
  secSuccessEncrypted: string;
  secErrEnterPassword: string;
  secErrEncryptFailed: string;

  // Tab 2: Unlock Encrypted PDF
  secUnlockCardTitle: string;
  secUnlockCardSub: string;
  secUnlockExternalSelected: string;
  secUnlockActiveEncrypted: string;
  secUnlockActiveDefault: string;
  secChooseLockedPdfBtn: string;
  secUnlockPwdLabel: string;
  secUnlockPwdPlaceholder: string;
  secUnlockFooterMeta: string;
  secUnlockDownloadBtn: string;
  secUnlockOpenEditorBtn: string;
  secErrSelectLockedPdf: string;
  secMethodLossless: string;
  secMethodUniversalAes: string;
  secSuccessUnlockDownload: string;
  secToastUnlockDownload: string;
  secErrUnlockFallback: string;

  // Tab 3: Embedded Signature Verification Banner, Pills & Audit Grid
  secSigBannerCountOne: string;
  secSigBannerCountMany: string;
  secSigBannerTampered: string;
  secSigBannerIncremental: string;
  secSigBannerVerified: string;
  secPillQesVerified: string;
  secPillGovCaVerified: string;
  secPillCryptoVerified: string;
  secPillValidModifiedAfter: string;
  secPillTamperedInvalid: string;
  secPillUnparseableCms: string;
  secTrustQesQualified: string;
  secTrustGovCaVerified: string;
  secTrustFallbackTrustedCa: string;
  secTrustFallbackGovCa: string;
  secTrustLocalTrusted: string;
  secTrustCaChainVerified: string;
  secTrustSelfSigned: string;
  secTrustExternalIssuer: string;
  secFallbackEmbeddedSigner: string;
  secFallbackSignedDoc: string;
  secChipDigest: string;
  secUnknownAlgorithm: string;
  secUnsupportedCurve: string;
  secUnknownPublicKey: string;
  secChipCertExpired: string;
  secAuditSummaryToggle: string;
  secAuditSubjectDn: string;
  secAuditIssuerDn: string;
  secAuditSerialValidity: string;
  secAuditCertFingerprint: string;
  secAuditKeyUsageEku: string;
  secAuditSubFilterTime: string;
  secAuditComputedDigest: string;
  secInvalidRange: string;
  secAuditSignedMsgDigest: string;

  // Verification Summary Presentation Mapping
  secSigSummaryTrustQualified: string;
  secSigSummaryTrustRoot: string;
  secSigSummaryValid: string;
  secSigSummaryIncremental: string;
  secSigSummaryTamperedDigest: string;
  secSigSummaryTamperedSig: string;
  secSigSummaryInvalidByteRange: string;
  secSigSummaryMissingCms: string;
  secSigSummaryParseError: string;
  secCmsVerifiedFallback: string;

  // Verification Checks Presentation Mapping
  secChkPrefixPass: string;
  secChkPrefixFail: string;
  secChkPrefixWarn: string;
  secChkPrefixInfo: string;
  secChkPrefixNote: string;
  secChkByteRangeOutOfBounds: string;
  secChkByteRangeFull: string;
  secChkByteRangeIncremental: string;
  secChkMissingCms: string;
  secChkParsedCmsOne: string;
  secChkParsedCmsMany: string;
  secChkSigningCertV2: string;
  secChkRfc3161Tsa: string;
  secChkQcStatements: string;
  secChkQcSeal: string;
  secChkQcQes: string;
  secChkQcSscdSuffix: string;
  secChkDigestMatch: string;
  secChkDigestMismatch: string;
  secChkSigVerified: string;
  secChkSigFailed: string;
  secChkSelfSignedPass: string;
  secChkSelfSignedFail: string;
  secChkChainRootOne: string;
  secChkChainRootMany: string;
  secChkChainEmbeddedOne: string;
  secChkChainEmbeddedMany: string;
  secChkExternalIssuerInfo: string;
  secChkChainFailed: string;
  secChkCertExpiredOn: string;

  // Government Authority Hints
  secGovHintTrMaliMuhur: string;
  secGovHintTrEimza: string;
  secGovHintDeGov: string;
  secGovHintEuQtsp: string;
  secGovHintUsFpki: string;
  secGovHintUkGov: string;
  secGovHintEidasQseal: string;
  secGovHintEidasQesSscd: string;
  secGovHintEidasQes: string;

  // KeyUsage & EKU Labels
  secKuDigitalSig: string;
  secKuContentCommitment: string;
  secKuKeyEncipherment: string;
  secKuDataEncipherment: string;
  secKuKeyAgreement: string;
  secKuCertSign: string;
  secKuCrlSign: string;
  secKuEncipherOnly: string;
  secKuDecipherOnly: string;
  secEkuServerAuth: string;
  secEkuClientAuth: string;
  secEkuCodeSigning: string;
  secEkuEmailProtection: string;
  secEkuRfc3161Tsa: string;
  secEkuOcspSigning: string;
  secEkuDocSigning: string;
  secEkuAdobeTrust: string;
  secEkuSmartCardLogon: string;
  secEkuPkinitClientAuth: string;

  // Encrypted Vault & Keystore
  secVaultLockedTitle: string;
  secVaultLockedDesc: string;
  secVaultPwdPlaceholder: string;
  secUnlockKeystoreBtn: string;
  secSuccessKeystoreUnlocked: string;
  secErrVaultPassphrase: string;
  secKeystoreTitle: string;
  secKeystoreSub: string;
  secImportP12Title: string;
  secImportP12Btn: string;
  secImportPemTitle: string;
  secNewCertBtn: string;
  secDecryptFileBanner: string;
  secFormatEncryptedPem: string;
  secFormatPkcs12: string;
  secContainerPwdPlaceholder: string;
  secDecryptSaveBtn: string;
  secFieldCnLabel: string;
  secFieldCnPlaceholder: string;
  secFieldOrgLabel: string;
  secFieldOrgPlaceholder: string;
  secFieldEmailLabel: string;
  secFieldEmailPlaceholder: string;
  secFieldCountryAlgLabel: string;
  secGeneratingKey: string;
  secGenerateCertBtn: string;
  secCertListEmpty: string;
  secCertChainChip: string;
  secCertIssuerCa: string;
  secCertValidityFallback: string;
  secExportP12PwdPlaceholder: string;
  secSaveP12Btn: string;
  secExportP12Title: string;
  secExportPemTitle: string;
  secDeleteIdentityTitle: string;
  secErrEnterCn: string;
  secSuccessCertGenerated: string;
  secErrCertGenerateFailed: string;
  secSuccessSandboxCreated: string;
  secErrSandboxFailed: string;
  secToastPemExported: string;
  secToastP12Exported: string;
  secErrP12ExportFailed: string;
  secSuccessPemImported: string;
  secErrInvalidPem: string;
  secSuccessKeyImported: string;
  secSuccessKeyImportedWithChainOne: string;
  secSuccessKeyImportedWithChainMany: string;
  secErrDecryptContainer: string;

  // Signing Options, Seal Preview & Hardware Token
  secModeCertSign: string;
  secModeHardwareToken: string;
  secSigStandardLabel: string;
  secSigStdPadesOpt: string;
  secSigStdPkcs7Opt: string;
  secPageSealPosLabel: string;
  secPageShortOpt: string;
  secSealPosBottomRight: string;
  secSealPosBottomLeft: string;
  secSealPosTopRight: string;
  secSignReasonLabel: string;
  secSignReasonPlaceholder: string;
  secSignLocationLabel: string;
  secSignLocationPlaceholder: string;
  secTsaUrlLabel: string;
  secTsaUrlPlaceholder: string;
  secVisibleSealLabel: string;
  secSealBadgeQes: string;
  secSealBadgePades: string;
  secSealBadgePkcs7: string;
  secSealPreviewSigner: string;
  secSealPreviewCa: string;
  secSealPreviewReason: string;
  secSealPreviewFp: string;
  secHwTokenDesc: string;
  secHwCardholderLabel: string;
  secHwAuthorityLabel: string;
  secHwStep1Btn: string;
  secHwDigestLabel: string;
  secHwDigestCopiedToast: string;
  secHwDownloadRangeBtn: string;
  secHwStep2Btn: string;
  secErrSelectCertFirst: string;
  secSuccessSignedDownload: string;
  secSuccessSignedWorkspace: string;
  secErrSignFailed: string;
  secSuccessHwPrepared: string;
  secErrHwPrepareFailed: string;
  secSuccessHwInjected: string;
  secToastHwSigned: string;
  secErrHwInjectFailed: string;
  secFooterHwMode: string;
  secFooterSigningAs: string;
  secFooterNoCert: string;
  secSignWorkspaceTitle: string;
  secSignWorkspaceBtn: string;
  secSignDownloadTitle: string;
  secSigningPdf: string;
  secSignDownloadBtn: string;

  // Trusted Root CAs & Government Authority Catalog
  secRootsTitle: string;
  secRootsDesc: string;
  secRootRegionTitle: string;
  secRegionTr: string;
  secRegionDe: string;
  secRegionEu: string;
  secRegionUs: string;
  secRegionUk: string;
  secRegionCh: string;
  secRegionGlobal: string;
  secImportRootCaBtn: string;
  secRootMetaLine: string;
  secRootSandboxTag: string;
  secRemoveRootCaTitle: string;
  secSuccessRootCaAddedOne: string;
  secSuccessRootCaAddedMany: string;
  secErrParseRootCa: string;
  secGovCatTrTitle: string;
  secGovCatTrLaw: string;
  secGovCatTrFmt: string;
  secGovCatDeTitle: string;
  secGovCatDeLaw: string;
  secGovCatDeFmt: string;
  secGovCatEuTitle: string;
  secGovCatEuFmt: string;
  secGovCatUsTitle: string;
  secGovCatUsFmt: string;
  secSandboxBtnTitle: string;
  secCreateSandboxChainBtn: string;

  // Service Error Translations
  secErrVaultLocked: string;
  secErrVaultMinLen: string;
  secErrP12WrongPassword: string;
  secErrP12InvalidPadding: string;
  secErrP12CorruptPadding: string;
  secErrP12InvalidBlock: string;
  secErrP12InvalidRc2: string;
  secErrUnsupportedPbes2Kdf: string;
  secErrPbes2WrongPwd: string;
  secErrUnsupportedPbes2Cipher: string;
  secErrUnsupportedPkcsOid: string;
  secErrMalformedEncKey: string;
  secErrInvalidP12File: string;
  secErrMalformedAuthSafe: string;
  secErrUnsupportedAuthSafe: string;
  secErrP12NoKey: string;
  secErrP12NoCert: string;
  secErrImportPkcs8: string;
  secErrNoRootCaFound: string;
  secErrP12ExportMinLen: string;
  secErrInvalidPemStructure: string;
  secErrPemNeedsPassword: string;
  secErrTsaHttp: string;
  secErrTsaInvalidToken: string;
  secErrMissingContentsSlot: string;
  secErrMissingByteRange: string;
  secErrByteRangeOverflow: string;
  secErrInvalidExternalP7s: string;
  secErrCmsTooLarge: string;
  secErrAsn1Malformed: string;

  // PasswordUnlockPromptModal
  secUnlockPromptEmptyErr: string;
  secMethodLosslessShort: string;
  secMethodAesShort: string;
  secUnlockPromptWrongErr: string;
  secUnlockPromptTitle: string;
  secUnlockPromptDesc: string;
  secUnlockPromptPwdPlaceholder: string;
  secUnlockOpenPdfBtn: string;
}

export const m5En: M5Dictionary = {
  secClose: 'Close',
  secCancelBtn: 'Cancel',
  secDecrypting: 'Decrypting…',
  secShowPassword: 'Show password',
  secHidePassword: 'Hide password',
  secUnknown: 'Unknown',
  secResetBtn: 'Reset',
  secCopyBtn: 'Copy',

  secDefaultOrg: 'pullMyDesk Verified',
  secDefaultSelfCertifiedOrg: 'pullMyDesk Self-Certified',
  secOrgImportedX509: 'Imported X.509 Identity',
  secDefaultSignReason: 'I approve this document',
  secFallbackSignReason: 'Document Approval',
  secFallbackHwReason: 'Government Electronic Signature',
  secDefaultSignLocation: 'Local Workstation',
  secDefaultHwSigner: 'Government Smart-Card Signer',
  secDefaultHwAuthority: 'TÜBİTAK Kamu SM / German QES / US PIV',

  secModalTitle: 'PDF Security, Encryption & X.509 Digital Signatures',
  secModalSubtitle:
    '100% local ISO 32000-1 password encryption, permanent unlock & PKCS#7 /ByteRange cryptographic signing',
  secTabProtect: 'Password Protect & Permissions',
  secTabUnlock: 'Unlock Encrypted PDF',
  secTabCertificates: 'X.509 Certificates & Sign',

  secProtectCardPasswordsTitle: 'Document Passwords',
  secProtectCardPasswordsSub: 'Standard 128-bit PDF Encryption (V=2, R=3)',
  secUserPwdLabel: 'User Open Password (required to view PDF)',
  secUserPwdPlaceholder: 'Leave blank if anyone can open, or set password…',
  secOwnerPwdLabel: 'Owner Permissions Password (required to edit/unlock restrictions)',
  secOwnerPwdPlaceholder: 'Defaults to User Password if left blank…',
  secProtectLocalNote:
    'Encrypts all page streams, strings, and embedded resources locally on your device. Zero passwords or files ever leave your machine.',
  secProtectCardPermsTitle: 'Granular Reader Permissions',
  secProtectCardPermsSub: 'ISO 32000-1 Table 22 /P Bitmask Enforcement',
  secPresetStrict: 'Strict Read-Only',
  secPresetFormsPrint: 'Print + Fill Forms',
  secPresetAllowAll: 'Allow All',
  secPermPrint: 'Allow Printing',
  secPermHighResPrint: 'High-Resolution Print',
  secPermCopy: 'Allow Copying Text & Graphics',
  secPermModify: 'Allow Modifying Contents',
  secPermAnnotateForms: 'Allow Form Filling & Comments',
  secPermPageAssembly: 'Allow Page Insert / Rotate / Delete',
  secActiveDocumentPrefix: 'Active document:',
  secEncryptingBusy: 'Encrypting PDF…',
  secEncryptDownloadBtn: 'Encrypt & Download Protected PDF',
  secSuccessEncrypted:
    'Encrypted "{fileName}" ({size}) with ISO 128-bit Standard Security',
  secErrEnterPassword:
    'Enter at least a User Open Password or an Owner Master Password.',
  secErrEncryptFailed: 'Encryption failed.',

  secUnlockCardTitle: 'Remove Password & Restrictions Permanently',
  secUnlockCardSub:
    'Supports Standard 40/128-bit lossless stream decryption plus AES-128 & AES-256 protected PDFs once authorized with the User or Owner password.',
  secUnlockExternalSelected: 'External locked PDF selected ({size})',
  secUnlockActiveEncrypted: 'Active workspace PDF carries an /Encrypt dictionary',
  secUnlockActiveDefault:
    'Active workspace PDF (or pick any password-locked .pdf file from disk →)',
  secChooseLockedPdfBtn: 'Choose Locked PDF…',
  secUnlockPwdLabel: 'Enter User Open Password or Owner Master Password',
  secUnlockPwdPlaceholder:
    'Document password (leave empty for owner-only empty user password)…',
  secUnlockFooterMeta: 'Strips /Encrypt trailer & decrypts streams locally',
  secUnlockDownloadBtn: 'Unlock & Download PDF',
  secUnlockOpenEditorBtn: 'Unlock & Open in Editor',
  secErrSelectLockedPdf: 'Please select an encrypted PDF file to unlock.',
  secMethodLossless: 'Bit-Exact Lossless Stream Decryption',
  secMethodUniversalAes: 'Universal AES Decryptor + Searchable Layer',
  secSuccessUnlockDownload:
    'Downloaded permanently unlocked "{fileName}" ({method}).',
  secToastUnlockDownload: 'Unlocked & downloaded "{fileName}"',
  secErrUnlockFallback: 'Incorrect password — could not decrypt this PDF.',

  secSigBannerCountOne: '{count} Embedded Digital Signature',
  secSigBannerCountMany: '{count} Embedded Digital Signatures',
  secSigBannerTampered: 'Cryptographic Tamper or Verification Failure Detected!',
  secSigBannerIncremental:
    'Cryptographically Valid (Incremental Changes Appended)',
  secSigBannerVerified: 'Cryptographically Verified via ASN.1 DER & WebCrypto',
  secPillQesVerified: 'QUALIFIED eIDAS / QES VERIFIED',
  secPillGovCaVerified: 'GOV ROOT CA VERIFIED',
  secPillCryptoVerified: 'CRYPTOGRAPHICALLY VERIFIED',
  secPillValidModifiedAfter: 'VALID REVISION · MODIFIED AFTER',
  secPillTamperedInvalid: 'TAMPERED / INVALID SIGNATURE',
  secPillUnparseableCms: 'UNPARSEABLE CMS PAYLOAD',
  secTrustQesQualified: 'QES Qualified ({root})',
  secTrustGovCaVerified: 'Trusted Root CA ({root})',
  secTrustFallbackTrustedCa: 'Trusted CA',
  secTrustFallbackGovCa: 'Gov CA',
  secTrustLocalTrusted: 'Local Vault Trusted',
  secTrustCaChainVerified: 'CA Chain Verified ({count})',
  secTrustSelfSigned: 'Self-Signed X.509',
  secTrustExternalIssuer: 'External Issuer (Import Root CA)',
  secFallbackEmbeddedSigner: 'Embedded X.509 Signer',
  secFallbackSignedDoc: 'Signed Document',
  secChipDigest: '{alg} Digest',
  secUnknownAlgorithm: 'Unknown Algorithm',
  secUnsupportedCurve: 'ECDSA (Unsupported Curve {curve})',
  secUnknownPublicKey: 'Unknown Public Key',
  secChipCertExpired: '⚠ Cert Expired',
  secAuditSummaryToggle:
    'Inspect X.509 Certificate, eIDAS qcStatements, ASN.1 Digests & Audit Trail',
  secAuditSubjectDn: 'Subject DN',
  secAuditIssuerDn: 'Issuer DN',
  secAuditSerialValidity: 'Serial / Validity',
  secAuditCertFingerprint: 'Cert SHA-256 Fingerprint',
  secAuditKeyUsageEku: 'KeyUsage / EKU',
  secAuditSubFilterTime: 'SubFilter / CMS Time',
  secAuditComputedDigest: 'Computed {alg}',
  secInvalidRange: 'Invalid Range',
  secAuditSignedMsgDigest: 'Signed CMS messageDigest',

  secSigSummaryTrustQualified: ' · Qualified ({root})',
  secSigSummaryTrustRoot: ' · Trusted Root CA ({root})',
  secSigSummaryValid:
    'Cryptographically verified ({padesLevel}, {sigAlg}, {pubKey}{trustSuffix}) — document intact.',
  secSigSummaryIncremental:
    'Cryptographically valid over signed revision ({padesLevel}, {sigAlg}{trustSuffix}), with subsequent incremental updates appended.',
  secSigSummaryTamperedDigest:
    'TAMPERED: PDF bytes no longer match the signed {digestAlg} messageDigest!',
  secSigSummaryTamperedSig:
    'INVALID SIGNATURE: {sigAlg} public-key verification failed!',
  secSigSummaryInvalidByteRange:
    'Invalid /ByteRange offsets in signature dictionary.',
  secSigSummaryMissingCms:
    'Could not extract ASN.1 DER CMS payload from /Contents.',
  secSigSummaryParseError: 'Could not verify ASN.1 CMS payload: {reason}',
  secCmsVerifiedFallback: 'CMS verified',

  secChkPrefixPass: 'PASS:',
  secChkPrefixFail: 'FAIL:',
  secChkPrefixWarn: 'WARN:',
  secChkPrefixInfo: 'INFO:',
  secChkPrefixNote: 'NOTE:',
  secChkByteRangeOutOfBounds:
    '/ByteRange offsets are out of document bounds.',
  secChkByteRangeFull:
    '/ByteRange spans 100% of PDF bytes outside /Contents.',
  secChkByteRangeIncremental:
    '/ByteRange covers {covered} of {total} bytes (incremental update appended after signing).',
  secChkMissingCms: 'Missing or empty /Contents PKCS#7 payload.',
  secChkParsedCmsOne:
    'Parsed ASN.1 DER CMS SignedData ({count} embedded X.509 certificate).',
  secChkParsedCmsMany:
    'Parsed ASN.1 DER CMS SignedData ({count} embedded X.509 certificates).',
  secChkSigningCertV2:
    'ETSI PAdES signingCertificateV2 (RFC 5035) authenticated attribute present.',
  secChkRfc3161Tsa:
    'RFC 3161 Timestamp Token (PAdES-B-T) present in unsignedAttrs.',
  secChkQcStatements: 'eIDAS qcStatements detected — {qcType}{sscd}.',
  secChkQcSeal: 'QSeal (Qualified Electronic Seal)',
  secChkQcQes: 'QES (Qualified Electronic Signature)',
  secChkQcSscdSuffix: ' + Hardware QSCD / Smart Card',
  secChkDigestMatch:
    'Document {alg} matches authenticated CMS messageDigest byte-for-byte.',
  secChkDigestMismatch:
    'Document {alg} DOES NOT match CMS messageDigest — PDF bytes were altered after signing!',
  secChkSigVerified:
    '{sigAlg} public-key cryptographic signature verified against {pubKey} X.509 SPKI.',
  secChkSigFailed: '{sigAlg} cryptographic signature verification FAILED!',
  secChkSelfSignedPass: 'Self-signed X.509 certificate signature verified.',
  secChkSelfSignedFail: 'X.509 certificate self-signature check failed.',
  secChkChainRootOne:
    'Verified {links} X.509 chain link cryptographically anchored to Trusted Root CA "{root}".',
  secChkChainRootMany:
    'Verified {links} X.509 chain links cryptographically anchored to Trusted Root CA "{root}".',
  secChkChainEmbeddedOne:
    'Verified {links} embedded X.509 certificate chain link (import issuer Root CA to establish government trust anchor).',
  secChkChainEmbeddedMany:
    'Verified {links} embedded X.509 certificate chain links (import issuer Root CA to establish government trust anchor).',
  secChkExternalIssuerInfo:
    'External issuer CA certificate is not embedded or imported in Trusted Gov Root Store (leaf signature verified directly).',
  secChkChainFailed:
    'X.509 certificate chain cryptographic verification failed.',
  secChkCertExpiredOn: 'Signer certificate expired on {date}.',

  secGovHintTrMaliMuhur: 'TR · Mali Mühür / Kamu SM (5070)',
  secGovHintTrEimza: 'TR · e-İmza / BTK Qualified CA (5070)',
  secGovHintDeGov: 'DE · German eIDAS / Gov Qualified CA',
  secGovHintEuQtsp: 'EU · eIDAS Qualified Trust Service Provider',
  secGovHintUsFpki: 'US · Federal PKI / PIV-CAC Government CA',
  secGovHintUkGov: 'UK · Government PKI Authority',
  secGovHintEidasQseal: 'eIDAS Qualified Electronic Seal (QSeal)',
  secGovHintEidasQesSscd: 'eIDAS Qualified Signature (QES / Hardware QSCD)',
  secGovHintEidasQes: 'eIDAS Qualified Electronic Signature (QES)',

  secKuDigitalSig: 'Digital Signature',
  secKuContentCommitment: 'Content Commitment (Non-Repudiation)',
  secKuKeyEncipherment: 'Key Encipherment',
  secKuDataEncipherment: 'Data Encipherment',
  secKuKeyAgreement: 'Key Agreement',
  secKuCertSign: 'Certificate Sign',
  secKuCrlSign: 'CRL Sign',
  secKuEncipherOnly: 'Encipher Only',
  secKuDecipherOnly: 'Decipher Only',
  secEkuServerAuth: 'Server Auth',
  secEkuClientAuth: 'Client Auth',
  secEkuCodeSigning: 'Code Signing',
  secEkuEmailProtection: 'Email Protection',
  secEkuRfc3161Tsa: 'RFC 3161 Timestamping',
  secEkuOcspSigning: 'OCSP Signing',
  secEkuDocSigning: 'Document Signing',
  secEkuAdobeTrust: 'Adobe Authentic Documents Trust',
  secEkuSmartCardLogon: 'Smart Card Logon',
  secEkuPkinitClientAuth: 'PKINIT Client Auth',

  secVaultLockedTitle:
    'Encrypted Certificate & Private Key Vault is Locked',
  secVaultLockedDesc:
    'Enter your Master Vault Passphrase (PBKDF2-SHA256 210K + AES-256-GCM) to decrypt your government .p12/.pfx keys and Trusted Root CAs.',
  secVaultPwdPlaceholder: 'Enter Master Vault Passphrase…',
  secUnlockKeystoreBtn: 'Unlock Keystore',
  secSuccessKeystoreUnlocked:
    'Unlocked AES-256-GCM encrypted keystore in memory.',
  secErrVaultPassphrase: 'Incorrect Master Vault Passphrase.',
  secKeystoreTitle: 'Encrypted X.509 & Gov Identities',
  secKeystoreSub: 'AES-256-GCM at rest · RSA & ECDSA · .p12/.pfx/.pem',
  secImportP12Title:
    'Import password-protected Government / eIDAS / ELSTER / Kamu SM / AATL .p12 or .pfx certificate',
  secImportP12Btn: 'Import .P12 / .PFX',
  secImportPemTitle:
    'Import PEM bundle (plain or encrypted PKCS#8 + CA chain)',
  secNewCertBtn: 'New',
  secDecryptFileBanner: 'Decrypt {fileName} ({format})',
  secFormatEncryptedPem: 'Encrypted PKCS#8 PEM',
  secFormatPkcs12: 'RFC 7292 PKCS#12 / PFX',
  secContainerPwdPlaceholder:
    'Certificate container password (leave empty if none)…',
  secDecryptSaveBtn: 'Decrypt & Save',
  secFieldCnLabel: 'Signer Common Name (CN) *',
  secFieldCnPlaceholder: 'e.g. Dr. Elena Vance',
  secFieldOrgLabel: 'Organization (O)',
  secFieldOrgPlaceholder: 'Company or Self-Certified',
  secFieldEmailLabel: 'Email Address',
  secFieldEmailPlaceholder: 'signer@domain.com',
  secFieldCountryAlgLabel: 'Country & Key Algorithm',
  secGeneratingKey: 'Generating Key…',
  secGenerateCertBtn: 'Generate {alg} X.509 Cert',
  secCertListEmpty:
    'Import an official government .p12 / .pfx (ELSTER, D-Trust, Kamu SM, AATL), a .pem bundle, generate an identity above, or create a 2-Tier Sandbox QES test chain below.',
  secCertChainChip: 'Chain ({count})',
  secCertIssuerCa: 'Issuer CA: {issuer}',
  secCertValidityFallback: 'Certificate Validity',
  secExportP12PwdPlaceholder: 'Export .p12 password (min 4 chars)',
  secSaveP12Btn: 'Save .p12',
  secExportP12Title:
    'Export password-encrypted RFC 7292 .p12 bundle (leaf + chain + key)',
  secExportPemTitle: 'Export portable .pem bundle',
  secDeleteIdentityTitle: 'Delete identity',
  secErrEnterCn: 'Please enter a Signer Full Name / Common Name (CN).',
  secSuccessCertGenerated:
    'Generated {alg} X.509 v3 certificate for "{commonName}" (stored AES-256-GCM encrypted).',
  secErrCertGenerateFailed: 'Failed to generate X.509 certificate.',
  secSuccessSandboxCreated:
    'Created 2-Tier Sandbox Root CA "{rootLabel}" + Qualified Leaf "{commonName}" (with ETSI qcStatements) — ready for offline PAdES-B test signing & Trusted Root verification!',
  secErrSandboxFailed: 'Failed to create sandbox CA chain.',
  secToastPemExported: 'Exported X.509 PEM bundle for "{commonName}"',
  secToastP12Exported:
    'Exported password-encrypted PKCS#12 (.p12) for "{commonName}"',
  secErrP12ExportFailed: 'PKCS#12 export failed.',
  secSuccessPemImported:
    'Imported X.509 identity "{commonName}" ({alg}, encrypted at rest).',
  secErrInvalidPem: 'Invalid PEM certificate bundle.',
  secSuccessKeyImported:
    'Imported "{commonName}" ({alg}) and sealed AES-256-GCM encrypted in vault.',
  secSuccessKeyImportedWithChainOne:
    'Imported "{commonName}" ({alg} + {chainCount} CA chain cert) and sealed AES-256-GCM encrypted in vault.',
  secSuccessKeyImportedWithChainMany:
    'Imported "{commonName}" ({alg} + {chainCount} CA chain certs) and sealed AES-256-GCM encrypted in vault.',
  secErrDecryptContainer: 'Failed to decrypt certificate container.',

  secModeCertSign: 'Certificate / .P12 Sign',
  secModeHardwareToken: 'Smart Card / USB e-İmza (.p7s)',
  secSigStandardLabel: 'PDF Signature Standard',
  secSigStdPadesOpt:
    'ETSI PAdES-B (/ETSI.CAdES.detached — EU eIDAS / TR 5070 / Gov)',
  secSigStdPkcs7Opt: 'Adobe PKCS#7 (/adbe.pkcs7.detached — Universal)',
  secPageSealPosLabel: 'Target Page & Seal Position',
  secPageShortOpt: 'p.{page}',
  secSealPosBottomRight: 'Bottom Right',
  secSealPosBottomLeft: 'Bottom Left',
  secSealPosTopRight: 'Top Right',
  secSignReasonLabel: 'Signing Reason',
  secSignReasonPlaceholder: 'e.g. Approved Official Filing…',
  secSignLocationLabel: 'Location',
  secSignLocationPlaceholder: 'e.g. Berlin, DE / Ankara, TR',
  secTsaUrlLabel:
    'Optional RFC 3161 TSA URL (PAdES-B-T — blank = 100% offline)',
  secTsaUrlPlaceholder:
    'Leave empty for offline PAdES-B-B (or e.g. https://freetsa.org/tsr)',
  secVisibleSealLabel:
    'Stamp Visible Tamper-Evident X.509 / Government Seal Box',
  secSealBadgeQes: 'QUALIFIED ELECTRONIC SIGNATURE (eIDAS / PAdES-B)',
  secSealBadgePades: 'ETSI PAdES-B DIGITAL SIGNATURE',
  secSealBadgePkcs7: 'DIGITALLY SIGNED (PKCS#7 / X.509)',
  secSealPreviewSigner: 'Signer: {name}',
  secSealPreviewCa: 'CA: {ca}',
  secSealPreviewReason: 'Reason: {reason}',
  secSealPreviewFp: 'SHA-256 FP: {fp}',
  secHwTokenDesc:
    'For non-exportable physical USB tokens & Smart Cards (TR e-İmza AKİS / Mali Mühür, DE D-Trust / nPA / DATEV, US DoD CAC / PIV): prepare the locked /ByteRange, sign with your card middleware, and inject the returned .p7s CMS signature.',
  secHwCardholderLabel: 'Cardholder Name (for Seal)',
  secHwAuthorityLabel: 'Issuing Authority Label',
  secHwStep1Btn: 'Step 1: Prepare Locked /ByteRange & Digest',
  secHwDigestLabel: 'SHA-256 Digest:',
  secHwDigestCopiedToast: 'Copied exact ByteRange SHA-256 digest!',
  secHwDownloadRangeBtn: 'Download .byterange.bin',
  secHwStep2Btn: 'Step 2: Inject Signed .p7s / .sig',
  secErrSelectCertFirst:
    'Create or import an X.509 / Government .p12/.pfx signing certificate first.',
  secSuccessSignedDownload:
    'Cryptographically signed ({profile}) & downloaded "{fileName}" ({size})',
  secSuccessSignedWorkspace:
    'Applied {profile} signature by "{commonName}" to current workspace document.',
  secErrSignFailed: 'Cryptographic signing failed.',
  secSuccessHwPrepared:
    'Prepared locked /ByteRange payload! Download signed-range.bin or copy the SHA-256 digest, sign it with your USB e-İmza / Smart-Card middleware, then upload the resulting .p7s/.sig file below.',
  secErrHwPrepareFailed: 'Could not prepare hardware token payload.',
  secSuccessHwInjected:
    'Injected external Smart-Card CMS signature (.p7s) & verified "{fileName}" ({summary}).',
  secToastHwSigned: 'Signed PDF with external Smart-Card CMS (.p7s)!',
  secErrHwInjectFailed: 'Failed to inject external .p7s signature.',
  secFooterHwMode:
    'Hardware Smart-Card / USB e-İmza Two-Step Detached CMS (.p7s) Mode',
  secFooterSigningAs: 'Signing ({profile}) as {name} ({alg})',
  secFooterNoCert:
    'Import a .p12/.pfx/.pem identity or create a local certificate to sign',
  secSignWorkspaceTitle: 'Embed digital signature into current workspace document',
  secSignWorkspaceBtn: 'Sign in Workspace',
  secSignDownloadTitle:
    'Cryptographically sign and download final tamper-evident PDF',
  secSigningPdf: 'Signing PDF…',
  secSignDownloadBtn: 'Sign & Download Final PDF',

  secRootsTitle: 'Trusted Government & eIDAS Root CAs ({count})',
  secRootsDesc:
    'Import official national Root CA certificates (.cer / .crt / .pem) to cryptographically verify government-signed PDFs 100% offline.',
  secRootRegionTitle: 'Region tag for imported Root CA',
  secRegionTr: 'TR · Türkiye',
  secRegionDe: 'DE · Germany',
  secRegionEu: 'EU · eIDAS',
  secRegionUs: 'US · Federal PKI',
  secRegionUk: 'UK · Gov',
  secRegionCh: 'CH · Swiss',
  secRegionGlobal: 'Global / AATL',
  secImportRootCaBtn: 'Import Root CA (.cer/.pem)',
  secRootMetaLine: '{org} · FP: {fp}…',
  secRootSandboxTag: 'SANDBOX TEST',
  secRemoveRootCaTitle: 'Remove Trusted Root CA',
  secSuccessRootCaAddedOne:
    'Added {count} Trusted Government Root CA certificate ({subjectCn}).',
  secSuccessRootCaAddedMany:
    'Added {count} Trusted Government Root CA certificates ({subjectCn}).',
  secErrParseRootCa: 'Could not parse Root CA certificate file.',
  secGovCatTrTitle: 'Türkiye e-İmza & Mali Mühür (NES)',
  secGovCatTrLaw: 'Law No. 5070 (TR) · ETSI PAdES-B',
  secGovCatTrFmt:
    'USB Token (AKİS / PKCS#11 → .p7s) or .p12/.pfx + Kamu SM Root .cer',
  secGovCatDeTitle: 'Germany / DACH Qualified Signature (QES) & ELSTER',
  secGovCatDeLaw: 'EU eIDAS (910/2014) · BNetzA · ETSI PAdES-B',
  secGovCatDeFmt:
    '.pfx/.p12 (ELSTER / D-Trust / DATEV) or Smart Card (.p7s) + Root .crt',
  secGovCatEuTitle: 'EU eIDAS QES / QSeal (FR, AT, ES, CH, IT)',
  secGovCatEuFmt:
    '.p12/.pfx (ECDSA / RSA + Full Chain) or Smart Card .p7s + QTSP Root .pem',
  secGovCatUsTitle: 'US Federal PKI, PIV / DoD CAC & Adobe AATL',
  secGovCatUsFmt:
    'Smart Card (PIV/CAC → .p7s) or AATL .p12/.pfx + Federal Common Policy Root .cer',
  secSandboxBtnTitle:
    'Creates a clearly marked SANDBOX Root CA + Qualified Leaf chain to test full PAdES-B + QES verification offline',
  secCreateSandboxChainBtn: 'Create Sandbox Test CA Chain',

  secErrVaultLocked:
    'Signature & Certificate Vault is locked. Enter your Master Passphrase to unlock.',
  secErrVaultMinLen: 'Master Vault Passphrase must be at least 6 characters.',
  secErrP12WrongPassword:
    'Decrypted block length invalid (wrong PKCS#12 password?).',
  secErrP12InvalidPadding:
    'Invalid PKCS#7 padding (incorrect password or unsupported cipher).',
  secErrP12CorruptPadding:
    'Corrupted PKCS#7 padding (incorrect password).',
  secErrP12InvalidBlock: 'Invalid 3DES-CBC ciphertext block length.',
  secErrP12InvalidRc2: 'Invalid RC2-CBC ciphertext length.',
  secErrUnsupportedPbes2Kdf: 'Unsupported PBES2 KDF OID: {oid}',
  secErrPbes2WrongPwd:
    'Failed to decrypt PBES2 AES-CBC payload — incorrect password.',
  secErrUnsupportedPbes2Cipher: 'Unsupported PBES2 encryption cipher OID: {oid}',
  secErrUnsupportedPkcsOid: 'Unsupported PKCS#12 / PKCS#8 encryption OID: {oid}',
  secErrMalformedEncKey: 'Malformed EncryptedPrivateKeyInfo ASN.1 structure.',
  secErrInvalidP12File: 'Not a valid ASN.1 PKCS#12 (.p12 / .pfx) file.',
  secErrMalformedAuthSafe: 'Malformed PKCS#12 AuthSafe ContentInfo.',
  secErrUnsupportedAuthSafe: 'Unsupported PKCS#12 AuthSafe type: {oid}',
  secErrP12NoKey: 'No private key found inside this PKCS#12 (.p12/.pfx) container.',
  secErrP12NoCert:
    'No X.509 certificate found inside this PKCS#12 (.p12/.pfx) container.',
  secErrImportPkcs8:
    'Could not import PKCS#8 private key (supported algorithms: RSA-2048/3072/4096 and ECDSA P-256/P-384/P-521).',
  secErrNoRootCaFound:
    'No valid X.509 Root CA certificate found in the uploaded file.',
  secErrP12ExportMinLen:
    'Choose a PKCS#12 (.p12) export password of at least 4 characters.',
  secErrInvalidPemStructure:
    'PEM file must contain -----BEGIN CERTIFICATE----- and -----BEGIN [ENCRYPTED] PRIVATE KEY----- (PKCS#8).',
  secErrPemNeedsPassword:
    'This PEM private key is password-encrypted. Please enter its password.',
  secErrTsaHttp: 'TSA server responded with HTTP {status}.',
  secErrTsaInvalidToken:
    'TSA server returned a response without a valid RFC 3161 timeStampToken.',
  secErrMissingContentsSlot:
    'Could not locate /Contents signature placeholder in serialized PDF.',
  secErrMissingByteRange:
    'Could not locate /ByteRange sentinel in serialized PDF.',
  secErrByteRangeOverflow: 'ByteRange string exceeded reserved sentinel width.',
  secErrInvalidExternalP7s:
    'External signature file is not a valid ASN.1 DER CMS / PKCS#7 SignedData (.p7s).',
  secErrCmsTooLarge:
    'CMS signature ({sigBytes} B) exceeds reserved /Contents slot ({maxBytes} B).',
  secErrAsn1Malformed: 'Invalid or truncated ASN.1 DER structure.',

  secUnlockPromptEmptyErr: 'Please enter the document password.',
  secMethodLosslessShort: 'Lossless Decryption',
  secMethodAesShort: 'AES Decryption',
  secUnlockPromptWrongErr:
    'Incorrect password. Please try the User or Owner password.',
  secUnlockPromptTitle: 'Password-Protected PDF',
  secUnlockPromptDesc:
    'This PDF is encrypted. Enter its User Open Password or Owner Password to decrypt it locally and open it in pullMyDesk.',
  secUnlockPromptPwdPlaceholder: 'Enter PDF password…',
  secUnlockOpenPdfBtn: 'Unlock & Open PDF',
};

export const m5Tr: M5Dictionary = {
  secClose: 'Kapat',
  secCancelBtn: 'İptal',
  secDecrypting: 'Şifre Çözülüyor…',
  secShowPassword: 'Şifreyi göster',
  secHidePassword: 'Şifreyi gizle',
  secUnknown: 'Bilinmiyor',
  secResetBtn: 'Sıfırla',
  secCopyBtn: 'Kopyala',

  secDefaultOrg: 'pullMyDesk Doğrulandı',
  secDefaultSelfCertifiedOrg: 'pullMyDesk Öz Onaylı',
  secOrgImportedX509: 'İçe Aktarılan X.509 Kimliği',
  secDefaultSignReason: 'Bu belgeyi onaylıyorum',
  secFallbackSignReason: 'Belge Onayı',
  secFallbackHwReason: 'Resmî Elektronik İmza',
  secDefaultSignLocation: 'Yerel İş İstasyonu',
  secDefaultHwSigner: 'Resmî Akıllı Kart İmzalayıcısı',
  secDefaultHwAuthority: 'TÜBİTAK Kamu SM / Alman QES / ABD PIV',

  secModalTitle: 'PDF Güvenliği, Şifreleme ve X.509 Dijital İmzalar',
  secModalSubtitle:
    '%100 yerel ISO 32000-1 şifreleme, kalıcı kilit açma ve PKCS#7 /ByteRange kriptografik imzalama',
  secTabProtect: 'Şifre Koruması ve İzinler',
  secTabUnlock: 'Şifreli PDF Kilidini Aç',
  secTabCertificates: 'X.509 Sertifikalar ve İmzala',

  secProtectCardPasswordsTitle: 'Belge Şifreleri',
  secProtectCardPasswordsSub: 'Standart 128-bit PDF Şifrelemesi (V=2, R=3)',
  secUserPwdLabel: 'Kullanıcı Açılış Şifresi (PDF’i görüntülemek için gerekir)',
  secUserPwdPlaceholder: 'Herkes açabilsin istiyorsanız boş bırakın veya şifre belirleyin…',
  secOwnerPwdLabel: 'Sahip İzin Şifresi (kısıtlamaları düzenlemek/kaldırmak için gerekir)',
  secOwnerPwdPlaceholder: 'Boş bırakılırsa Kullanıcı Şifresi varsayılır…',
  secProtectLocalNote:
    'Tüm sayfa akışlarını, metinleri ve gömülü kaynakları cihazınızda yerel olarak şifreler. Hiçbir şifre veya dosya bilgisayarınızdan dışarı çıkmaz.',
  secProtectCardPermsTitle: 'Ayrıntılı Okuyucu İzinleri',
  secProtectCardPermsSub: 'ISO 32000-1 Tablo 22 /P Bit Maskesi Uygulaması',
  secPresetStrict: 'Salt Okunur (Sıkı)',
  secPresetFormsPrint: 'Yazdır + Form Doldur',
  secPresetAllowAll: 'Tümüne İzin Ver',
  secPermPrint: 'Yazdırmaya İzin Ver',
  secPermHighResPrint: 'Yüksek Çözünürlüklü Yazdırma',
  secPermCopy: 'Metin ve Grafik Kopyalamaya İzin Ver',
  secPermModify: 'İçerik Değiştirmeye İzin Ver',
  secPermAnnotateForms: 'Form Doldurma ve Yorumlara İzin Ver',
  secPermPageAssembly: 'Sayfa Ekleme / Döndürme / Silmeye İzin Ver',
  secActiveDocumentPrefix: 'Etkin belge:',
  secEncryptingBusy: 'PDF Şifreleniyor…',
  secEncryptDownloadBtn: 'Şifrele ve Korumalı PDF’i İndir',
  secSuccessEncrypted:
    '"{fileName}" ({size}) ISO 128-bit Standart Güvenlik ile şifrelendi',
  secErrEnterPassword:
    'En az bir Kullanıcı Açılış Şifresi veya Sahip Ana Şifresi girin.',
  secErrEncryptFailed: 'Şifreleme başarısız oldu.',

  secUnlockCardTitle: 'Şifreyi ve Kısıtlamaları Kalıcı Olarak Kaldır',
  secUnlockCardSub:
    'Kullanıcı veya Sahip şifresiyle doğrulandığında Standart 40/128-bit kayıpsız akış şifre çözmenin yanı sıra AES-128 ve AES-256 korumalı PDF’leri de destekler.',
  secUnlockExternalSelected: 'Harici şifreli PDF seçildi ({size})',
  secUnlockActiveEncrypted: 'Etkin çalışma alanı PDF’i bir /Encrypt sözlüğü içeriyor',
  secUnlockActiveDefault:
    'Etkin çalışma alanı PDF’i (veya diskten şifre kilitli bir .pdf dosyası seçin →)',
  secChooseLockedPdfBtn: 'Kilitli PDF Seç…',
  secUnlockPwdLabel: 'Kullanıcı Açılış Şifresini veya Sahip Ana Şifresini Girin',
  secUnlockPwdPlaceholder:
    'Belge şifresi (yalnızca sahip şifreli boş kullanıcı şifresi için boş bırakın)…',
  secUnlockFooterMeta: '/Encrypt son bilgisini kaldırır ve akışları yerel olarak çözer',
  secUnlockDownloadBtn: 'Kilidi Aç ve PDF’i İndir',
  secUnlockOpenEditorBtn: 'Kilidi Aç ve Düzenleyicide Aç',
  secErrSelectLockedPdf: 'Lütfen kilidini açmak için şifreli bir PDF dosyası seçin.',
  secMethodLossless: 'Bit-Düzeyinde Kayıpsız Akış Çözme',
  secMethodUniversalAes: 'Evrensel AES Çözücü + Aranabilir Katman',
  secSuccessUnlockDownload:
    'Kalıcı olarak kilidi açılmış "{fileName}" indirildi ({method}).',
  secToastUnlockDownload: '"{fileName}" kilidi açıldı ve indirildi',
  secErrUnlockFallback: 'Şifre hatalı — bu PDF dosyasının şifresi çözülemedi.',

  secSigBannerCountOne: '{count} Gömülü Dijital İmza',
  secSigBannerCountMany: '{count} Gömülü Dijital İmza',
  secSigBannerTampered:
    'Kriptografik Müdahale veya Doğrulama Hatası Algılandı!',
  secSigBannerIncremental:
    'Kriptografik Olarak Geçerli (İmzadan Sonra Ek Değişiklik Yapılmış)',
  secSigBannerVerified: 'ASN.1 DER ve WebCrypto ile Kriptografik Olarak Doğrulandı',
  secPillQesVerified: 'NİTELİKLİ eIDAS / QES DOĞRULANDI',
  secPillGovCaVerified: 'RESMÎ KÖK CA DOĞRULANDI',
  secPillCryptoVerified: 'KRİPTOGRAFİK OLARAK DOĞRULANDI',
  secPillValidModifiedAfter: 'GEÇERLİ REVİZYON · SONRADAN DEĞİŞTİRİLDİ',
  secPillTamperedInvalid: 'DEĞİŞTİRİLMİŞ / GEÇERSİZ İMZA',
  secPillUnparseableCms: 'AYRIŞTIRILAMAYAN CMS VERİSİ',
  secTrustQesQualified: 'QES Nitelikli ({root})',
  secTrustGovCaVerified: 'Güvenilir Kök CA ({root})',
  secTrustFallbackTrustedCa: 'Güvenilir CA',
  secTrustFallbackGovCa: 'Resmî CA',
  secTrustLocalTrusted: 'Yerel Kasa Güvenilir',
  secTrustCaChainVerified: 'CA Zinciri Doğrulandı ({count})',
  secTrustSelfSigned: 'Öz İmzalı X.509',
  secTrustExternalIssuer: 'Harici Sağlayıcı (Kök CA İçe Aktar)',
  secFallbackEmbeddedSigner: 'Gömülü X.509 İmzalayıcısı',
  secFallbackSignedDoc: 'İmzalanmış Belge',
  secChipDigest: '{alg} Özeti',
  secUnknownAlgorithm: 'Bilinmeyen Algoritma',
  secUnsupportedCurve: 'ECDSA (Desteklenmeyen Eğri {curve})',
  secUnknownPublicKey: 'Bilinmeyen Açık Anahtar',
  secChipCertExpired: '⚠ Sertifika Süresi Dolmuş',
  secAuditSummaryToggle:
    'X.509 Sertifikasını, eIDAS qcStatements, ASN.1 Özetlerini ve Denetim Kaydını İncele',
  secAuditSubjectDn: 'Özne DN',
  secAuditIssuerDn: 'Sağlayıcı DN',
  secAuditSerialValidity: 'Seri No / Geçerlilik',
  secAuditCertFingerprint: 'Sertifika SHA-256 Parmak İzi',
  secAuditKeyUsageEku: 'KeyUsage / EKU',
  secAuditSubFilterTime: 'SubFilter / CMS Zamanı',
  secAuditComputedDigest: 'Hesaplanan {alg}',
  secInvalidRange: 'Geçersiz Aralık',
  secAuditSignedMsgDigest: 'İmzalı CMS messageDigest',

  secSigSummaryTrustQualified: ' · Nitelikli ({root})',
  secSigSummaryTrustRoot: ' · Güvenilir Kök CA ({root})',
  secSigSummaryValid:
    'Kriptografik olarak doğrulandı ({padesLevel}, {sigAlg}, {pubKey}{trustSuffix}) — belge bütünlüğü tam.',
  secSigSummaryIncremental:
    'İmzalanan revizyon üzerinde kriptografik olarak geçerli ({padesLevel}, {sigAlg}{trustSuffix}), sonrasında artımlı güncellemeler eklenmiş.',
  secSigSummaryTamperedDigest:
    'MÜDAHALE: PDF baytları artık imzalı {digestAlg} messageDigest değeriyle eşleşmiyor!',
  secSigSummaryTamperedSig:
    'GEÇERSİZ İMZA: {sigAlg} açık anahtar doğrulaması başarısız oldu!',
  secSigSummaryInvalidByteRange:
    'İmza sözlüğündeki /ByteRange konumları geçersiz.',
  secSigSummaryMissingCms:
    '/Contents alanından ASN.1 DER CMS verisi çıkarılamadı.',
  secSigSummaryParseError: 'ASN.1 CMS verisi doğrulanamadı: {reason}',
  secCmsVerifiedFallback: 'CMS doğrulandı',

  secChkPrefixPass: 'GEÇTİ:',
  secChkPrefixFail: 'BAŞARISIZ:',
  secChkPrefixWarn: 'UYARI:',
  secChkPrefixInfo: 'BİLGİ:',
  secChkPrefixNote: 'NOT:',
  secChkByteRangeOutOfBounds:
    '/ByteRange konumları belge sınırlarının dışında.',
  secChkByteRangeFull:
    '/ByteRange, /Contents dışındaki PDF baytlarının %100’ünü kapsıyor.',
  secChkByteRangeIncremental:
    '/ByteRange, {total} baytın {covered} baytını kapsıyor (imzalamadan sonra artımlı güncelleme eklenmiş).',
  secChkMissingCms: '/Contents PKCS#7 verisi eksik veya boş.',
  secChkParsedCmsOne:
    'ASN.1 DER CMS SignedData ayrıştırıldı ({count} gömülü X.509 sertifikası).',
  secChkParsedCmsMany:
    'ASN.1 DER CMS SignedData ayrıştırıldı ({count} gömülü X.509 sertifikası).',
  secChkSigningCertV2:
    'ETSI PAdES signingCertificateV2 (RFC 5035) doğrulanmış özniteliği mevcut.',
  secChkRfc3161Tsa:
    'unsignedAttrs içinde RFC 3161 Zaman Damgası Belirteci (PAdES-B-T) mevcut.',
  secChkQcStatements: 'eIDAS qcStatements algılandı — {qcType}{sscd}.',
  secChkQcSeal: 'QSeal (Nitelikli Elektronik Mühür)',
  secChkQcQes: 'QES (Nitelikli Elektronik İmza)',
  secChkQcSscdSuffix: ' + Donanım QSCD / Akıllı Kart',
  secChkDigestMatch:
    'Belge {alg} özeti doğrulanmış CMS messageDigest ile bayt bayt eşleşiyor.',
  secChkDigestMismatch:
    'Belge {alg} özeti CMS messageDigest ile EŞLEŞMİYOR — PDF baytları imzalamadan sonra değiştirilmiş!',
  secChkSigVerified:
    '{sigAlg} açık anahtar kriptografik imzası {pubKey} X.509 SPKI ile doğrulandı.',
  secChkSigFailed: '{sigAlg} kriptografik imza doğrulaması BAŞARISIZ!',
  secChkSelfSignedPass: 'Öz imzalı X.509 sertifika imzası doğrulandı.',
  secChkSelfSignedFail: 'X.509 sertifika öz imza denetimi başarısız oldu.',
  secChkChainRootOne:
    'Güvenilir Kök CA "{root}" ile kriptografik olarak ilişkilendirilen {links} X.509 zincir bağlantısı doğrulandı.',
  secChkChainRootMany:
    'Güvenilir Kök CA "{root}" ile kriptografik olarak ilişkilendirilen {links} X.509 zincir bağlantısı doğrulandı.',
  secChkChainEmbeddedOne:
    '{links} gömülü X.509 sertifika zinciri bağlantısı doğrulandı (resmî güven çapası için sağlayıcı Kök CA’sını içe aktarın).',
  secChkChainEmbeddedMany:
    '{links} gömülü X.509 sertifika zinciri bağlantısı doğrulandı (resmî güven çapası için sağlayıcı Kök CA’sını içe aktarın).',
  secChkExternalIssuerInfo:
    'Harici sağlayıcı CA sertifikası gömülü değil ve Güvenilir Resmî Kök Deposuna aktarılmamış (yaprak imza doğrudan doğrulandı).',
  secChkChainFailed:
    'X.509 sertifika zinciri kriptografik doğrulaması başarısız oldu.',
  secChkCertExpiredOn: 'İmzalayıcı sertifikasının süresi {date} tarihinde doldu.',

  secGovHintTrMaliMuhur: 'TR · Mali Mühür / Kamu SM (5070)',
  secGovHintTrEimza: 'TR · e-İmza / BTK Nitelikli CA (5070)',
  secGovHintDeGov: 'DE · Alman eIDAS / Resmî Nitelikli CA',
  secGovHintEuQtsp: 'AB · eIDAS Nitelikli Güven Hizmeti Sağlayıcısı',
  secGovHintUsFpki: 'ABD · Federal PKI / PIV-CAC Resmî CA',
  secGovHintUkGov: 'BK · Resmî PKI Otoritesi',
  secGovHintEidasQseal: 'eIDAS Nitelikli Elektronik Mühür (QSeal)',
  secGovHintEidasQesSscd: 'eIDAS Nitelikli İmza (QES / Donanım QSCD)',
  secGovHintEidasQes: 'eIDAS Nitelikli Elektronik İmza (QES)',

  secKuDigitalSig: 'Dijital İmza',
  secKuContentCommitment: 'İçerik Onayı (İnkâr Edilemezlik)',
  secKuKeyEncipherment: 'Anahtar Şifreleme',
  secKuDataEncipherment: 'Veri Şifreleme',
  secKuKeyAgreement: 'Anahtar Anlaşması',
  secKuCertSign: 'Sertifika İmzalama',
  secKuCrlSign: 'CRL İmzalama',
  secKuEncipherOnly: 'Yalnızca Şifreleme',
  secKuDecipherOnly: 'Yalnızca Şifre Çözme',
  secEkuServerAuth: 'Sunucu Kimlik Doğrulama',
  secEkuClientAuth: 'İstemci Kimlik Doğrulama',
  secEkuCodeSigning: 'Kod İmzalama',
  secEkuEmailProtection: 'E-posta Koruması',
  secEkuRfc3161Tsa: 'RFC 3161 Zaman Damgası',
  secEkuOcspSigning: 'OCSP İmzalama',
  secEkuDocSigning: 'Belge İmzalama',
  secEkuAdobeTrust: 'Adobe Özgün Belgeler Güveni',
  secEkuSmartCardLogon: 'Akıllı Kart Oturumu',
  secEkuPkinitClientAuth: 'PKINIT İstemci Doğrulama',

  secVaultLockedTitle: 'Şifreli Sertifika ve Özel Anahtar Kasası Kilitli',
  secVaultLockedDesc:
    'Resmî .p12/.pfx anahtarlarınızı ve Güvenilir Kök CA sertifikalarınızı çözmek için Ana Kasa Şifrenizi (PBKDF2-SHA256 210K + AES-256-GCM) girin.',
  secVaultPwdPlaceholder: 'Ana Kasa Şifresini girin…',
  secUnlockKeystoreBtn: 'Kasayı Aç',
  secSuccessKeystoreUnlocked:
    'AES-256-GCM şifreli anahtar deposu bellekte açıldı.',
  secErrVaultPassphrase: 'Ana Kasa Şifresi hatalı.',
  secKeystoreTitle: 'Şifreli X.509 ve Resmî Kimlikler',
  secKeystoreSub: 'Depolamada AES-256-GCM · RSA & ECDSA · .p12/.pfx/.pem',
  secImportP12Title:
    'Şifre korumalı Resmî / eIDAS / ELSTER / Kamu SM / AATL .p12 veya .pfx sertifikası içe aktar',
  secImportP12Btn: '.P12 / .PFX İçe Aktar',
  secImportPemTitle:
    'PEM paketi içe aktar (düz veya şifreli PKCS#8 + CA zinciri)',
  secNewCertBtn: 'Yeni',
  secDecryptFileBanner: '{fileName} dosyasının şifresini çöz ({format})',
  secFormatEncryptedPem: 'Şifreli PKCS#8 PEM',
  secFormatPkcs12: 'RFC 7292 PKCS#12 / PFX',
  secContainerPwdPlaceholder:
    'Sertifika paketi şifresi (yoksa boş bırakın)…',
  secDecryptSaveBtn: 'Çöz ve Kaydet',
  secFieldCnLabel: 'İmzalayıcı Adı Soyadı / Ortak Ad (CN) *',
  secFieldCnPlaceholder: 'örn. Dr. Ayşe Yılmaz',
  secFieldOrgLabel: 'Kurum (O)',
  secFieldOrgPlaceholder: 'Şirket veya Öz Onaylı',
  secFieldEmailLabel: 'E-posta Adresi',
  secFieldEmailPlaceholder: 'imzaci@alanadi.com',
  secFieldCountryAlgLabel: 'Ülke ve Anahtar Algoritması',
  secGeneratingKey: 'Anahtar Oluşturuluyor…',
  secGenerateCertBtn: '{alg} X.509 Sertifikası Oluştur',
  secCertListEmpty:
    'Resmî bir .p12 / .pfx (ELSTER, D-Trust, Kamu SM, AATL) veya .pem paketi içe aktarın, yukarıdan bir kimlik oluşturun ya da aşağıdan 2 Katmanlı Deneme QES test zinciri kurun.',
  secCertChainChip: 'Zincir ({count})',
  secCertIssuerCa: 'Sağlayıcı CA: {issuer}',
  secCertValidityFallback: 'Sertifika Geçerliliği',
  secExportP12PwdPlaceholder: 'Dışa aktarma .p12 şifresi (en az 4 krk)',
  secSaveP12Btn: '.p12 Kaydet',
  secExportP12Title:
    'Şifre korumalı RFC 7292 .p12 paketi dışa aktar (sertifika + zincir + anahtar)',
  secExportPemTitle: 'Taşınabilir .pem paketi dışa aktar',
  secDeleteIdentityTitle: 'Kimliği sil',
  secErrEnterCn: 'Lütfen İmzalayıcı Adı Soyadı / Ortak Ad (CN) girin.',
  secSuccessCertGenerated:
    '"{commonName}" için {alg} X.509 v3 sertifikası oluşturuldu (AES-256-GCM şifreli kaydedildi).',
  secErrCertGenerateFailed: 'X.509 sertifikası oluşturulamadı.',
  secSuccessSandboxCreated:
    '2 Katmanlı Deneme Kök CA "{rootLabel}" + Nitelikli Yaprak "{commonName}" (ETSI qcStatements ile) oluşturuldu — çevrimdışı PAdES-B test imzalama ve Güvenilir Kök doğrulaması için hazır!',
  secErrSandboxFailed: 'Deneme CA zinciri oluşturulamadı.',
  secToastPemExported: '"{commonName}" için X.509 PEM paketi dışa aktarıldı',
  secToastP12Exported:
    '"{commonName}" için şifreli PKCS#12 (.p12) dışa aktarıldı',
  secErrP12ExportFailed: 'PKCS#12 dışa aktarma başarısız oldu.',
  secSuccessPemImported:
    '"{commonName}" X.509 kimliği içe aktarıldı ({alg}, depolamada şifreli).',
  secErrInvalidPem: 'Geçersiz PEM sertifika paketi.',
  secSuccessKeyImported:
    '"{commonName}" ({alg}) içe aktarıldı ve kasada AES-256-GCM şifreli olarak mühürlendi.',
  secSuccessKeyImportedWithChainOne:
    '"{commonName}" ({alg} + {chainCount} CA zincir sertifikası) içe aktarıldı ve kasada AES-256-GCM şifreli olarak mühürlendi.',
  secSuccessKeyImportedWithChainMany:
    '"{commonName}" ({alg} + {chainCount} CA zincir sertifikası) içe aktarıldı ve kasada AES-256-GCM şifreli olarak mühürlendi.',
  secErrDecryptContainer: 'Sertifika paketinin şifresi çözülemedi.',

  secModeCertSign: 'Sertifika / .P12 İmzala',
  secModeHardwareToken: 'Akıllı Kart / USB e-İmza (.p7s)',
  secSigStandardLabel: 'PDF İmza Standardı',
  secSigStdPadesOpt:
    'ETSI PAdES-B (/ETSI.CAdES.detached — AB eIDAS / TR 5070 / Resmî)',
  secSigStdPkcs7Opt: 'Adobe PKCS#7 (/adbe.pkcs7.detached — Evrensel)',
  secPageSealPosLabel: 'Hedef Sayfa ve Mühür Konumu',
  secPageShortOpt: 's.{page}',
  secSealPosBottomRight: 'Sağ Alt',
  secSealPosBottomLeft: 'Sol Alt',
  secSealPosTopRight: 'Sağ Üst',
  secSignReasonLabel: 'İmzalama Nedeni',
  secSignReasonPlaceholder: 'örn. Onaylı Resmî Başvuru…',
  secSignLocationLabel: 'Konum',
  secSignLocationPlaceholder: 'örn. Ankara, TR / Berlin, DE',
  secTsaUrlLabel:
    'İsteğe Bağlı RFC 3161 TSA URL (PAdES-B-T — boş = %100 çevrimdışı)',
  secTsaUrlPlaceholder:
    'Çevrimdışı PAdES-B-B için boş bırakın (veya örn. https://freetsa.org/tsr)',
  secVisibleSealLabel:
    'Görünür Müdahaleye Karşı Korumalı X.509 / Resmî Mühür Kutusu Bas',
  secSealBadgeQes: 'NİTELİKLİ ELEKTRONİK İMZA (eIDAS / PAdES-B)',
  secSealBadgePades: 'ETSI PAdES-B DİJİTAL İMZA',
  secSealBadgePkcs7: 'DİJİTAL OLARAK İMZALANDI (PKCS#7 / X.509)',
  secSealPreviewSigner: 'İmzalayan: {name}',
  secSealPreviewCa: 'CA: {ca}',
  secSealPreviewReason: 'Neden: {reason}',
  secSealPreviewFp: 'SHA-256 Parmak İzi: {fp}',
  secHwTokenDesc:
    'Dışa aktarılamayan fiziksel USB token ve Akıllı Kartlar için (TR e-İmza AKİS / Mali Mühür, DE D-Trust / nPA / DATEV, US DoD CAC / PIV): kilitli /ByteRange verisini hazırlayın, kart yazılımınızla imzalayın ve oluşan .p7s CMS imzasını aşağıya yükleyin.',
  secHwCardholderLabel: 'Kart Sahibi Adı (Mühür İçin)',
  secHwAuthorityLabel: 'Sertifika Sağlayıcı Etiketi',
  secHwStep1Btn: 'Adım 1: Kilitli /ByteRange ve Özeti Hazırla',
  secHwDigestLabel: 'SHA-256 Özeti:',
  secHwDigestCopiedToast: 'Tam ByteRange SHA-256 özeti kopyalandı!',
  secHwDownloadRangeBtn: '.byterange.bin İndir',
  secHwStep2Btn: 'Adım 2: İmzalı .p7s / .sig Yükle',
  secErrSelectCertFirst:
    'Önce bir X.509 / Resmî .p12/.pfx imza sertifikası oluşturun veya içe aktarın.',
  secSuccessSignedDownload:
    'Kriptografik olarak imzalandı ({profile}) ve "{fileName}" ({size}) indirildi',
  secSuccessSignedWorkspace:
    '"{commonName}" imzası ({profile}) geçerli çalışma alanı belgesine uygulandı.',
  secErrSignFailed: 'Kriptografik imzalama başarısız oldu.',
  secSuccessHwPrepared:
    'Kilitli /ByteRange verisi hazırlandı! signed-range.bin dosyasını indirin veya SHA-256 özetini kopyalayın, USB e-İmza / Akıllı Kart yazılımınızla imzalayın ve oluşan .p7s/.sig dosyasını aşağıya yükleyin.',
  secErrHwPrepareFailed: 'Donanım anahtarı verisi hazırlanamadı.',
  secSuccessHwInjected:
    'Harici Akıllı Kart CMS imzası (.p7s) yerleştirildi ve "{fileName}" doğrulandı ({summary}).',
  secToastHwSigned: 'PDF harici Akıllı Kart CMS (.p7s) ile imzalandı!',
  secErrHwInjectFailed: 'Harici .p7s imzası yerleştirilemedi.',
  secFooterHwMode:
    'Donanım Akıllı Kart / USB e-İmza İki Adımlı Ayrık CMS (.p7s) Modu',
  secFooterSigningAs: '({profile}) ile {name} ({alg}) olarak imzalanıyor',
  secFooterNoCert:
    'İmzalamak için bir .p12/.pfx/.pem kimliği içe aktarın veya yerel sertifika oluşturun',
  secSignWorkspaceTitle: 'Geçerli çalışma alanı belgesine dijital imza göm',
  secSignWorkspaceBtn: 'Çalışma Alanında İmzala',
  secSignDownloadTitle:
    'Kriptografik olarak imzala ve müdahaleye korumalı son PDF’i indir',
  secSigningPdf: 'PDF İmzalanıyor…',
  secSignDownloadBtn: 'İmzala ve Son PDF’i İndir',

  secRootsTitle: 'Güvenilir Resmî ve eIDAS Kök CA Sertifikaları ({count})',
  secRootsDesc:
    'Resmî imzalı PDF’leri %100 çevrimdışı kriptografik olarak doğrulamak için ulusal Kök CA sertifikalarını (.cer / .crt / .pem) içe aktarın.',
  secRootRegionTitle: 'İçe aktarılan Kök CA için bölge etiketi',
  secRegionTr: 'TR · Türkiye',
  secRegionDe: 'DE · Almanya',
  secRegionEu: 'AB · eIDAS',
  secRegionUs: 'ABD · Federal PKI',
  secRegionUk: 'BK · Kamu',
  secRegionCh: 'CH · İsviçre',
  secRegionGlobal: 'Küresel / AATL',
  secImportRootCaBtn: 'Kök CA İçe Aktar (.cer/.pem)',
  secRootMetaLine: '{org} · Parmak İzi: {fp}…',
  secRootSandboxTag: 'DENEME (SANDBOX)',
  secRemoveRootCaTitle: 'Güvenilir Kök CA’yı Kaldır',
  secSuccessRootCaAddedOne:
    '{count} Güvenilir Resmî Kök CA sertifikası eklendi ({subjectCn}).',
  secSuccessRootCaAddedMany:
    '{count} Güvenilir Resmî Kök CA sertifikası eklendi ({subjectCn}).',
  secErrParseRootCa: 'Kök CA sertifika dosyası ayrıştırılamadı.',
  secGovCatTrTitle: 'Türkiye e-İmza ve Mali Mühür (NES)',
  secGovCatTrLaw: '5070 Sayılı Kanun · ETSI PAdES-B',
  secGovCatTrFmt:
    'USB Token (AKİS / PKCS#11 → .p7s) veya .p12/.pfx + Kamu SM Kök .cer',
  secGovCatDeTitle: 'Almanya / DACH Nitelikli İmza (QES) ve ELSTER',
  secGovCatDeLaw: 'AB eIDAS (910/2014) · BNetzA · ETSI PAdES-B',
  secGovCatDeFmt:
    '.pfx/.p12 (ELSTER / D-Trust / DATEV) veya Akıllı Kart (.p7s) + Kök .crt',
  secGovCatEuTitle: 'AB eIDAS QES / QSeal (FR, AT, ES, CH, IT)',
  secGovCatEuFmt:
    '.p12/.pfx (ECDSA / RSA + Tam Zincir) veya Akıllı Kart .p7s + QTSP Kök .pem',
  secGovCatUsTitle: 'ABD Federal PKI, PIV / DoD CAC ve Adobe AATL',
  secGovCatUsFmt:
    'Akıllı Kart (PIV/CAC → .p7s) veya AATL .p12/.pfx + Federal Ortak İlke Kök .cer',
  secSandboxBtnTitle:
    'Çevrimdışı tam PAdES-B + QES doğrulamasını test etmek için açıkça işaretlenmiş bir DENEME Kök CA + Nitelikli Yaprak zinciri oluşturur',
  secCreateSandboxChainBtn: 'Deneme Test CA Zinciri Oluştur',

  secErrVaultLocked:
    'İmza ve Sertifika Kasası kilitli. Açmak için Ana Kasa Şifrenizi girin.',
  secErrVaultMinLen: 'Ana Kasa Şifresi en az 6 karakter olmalıdır.',
  secErrP12WrongPassword:
    'Çözülen blok uzunluğu geçersiz (PKCS#12 şifresi hatalı olabilir).',
  secErrP12InvalidPadding:
    'Geçersiz PKCS#7 dolgusu (hatalı şifre veya desteklenmeyen şifreleme).',
  secErrP12CorruptPadding: 'Bozuk PKCS#7 dolgusu (hatalı şifre).',
  secErrP12InvalidBlock: 'Geçersiz 3DES-CBC şifreli metin blok uzunluğu.',
  secErrP12InvalidRc2: 'Geçersiz RC2-CBC şifreli metin uzunluğu.',
  secErrUnsupportedPbes2Kdf: 'Desteklenmeyen PBES2 KDF OID: {oid}',
  secErrPbes2WrongPwd:
    'PBES2 AES-CBC verisinin şifresi çözülemedi — şifre hatalı.',
  secErrUnsupportedPbes2Cipher:
    'Desteklenmeyen PBES2 şifreleme algoritması OID: {oid}',
  secErrUnsupportedPkcsOid:
    'Desteklenmeyen PKCS#12 / PKCS#8 şifreleme OID: {oid}',
  secErrMalformedEncKey: 'Bozuk EncryptedPrivateKeyInfo ASN.1 yapısı.',
  secErrInvalidP12File: 'Geçerli bir ASN.1 PKCS#12 (.p12 / .pfx) dosyası değil.',
  secErrMalformedAuthSafe: 'Bozuk PKCS#12 AuthSafe ContentInfo yapısı.',
  secErrUnsupportedAuthSafe: 'Desteklenmeyen PKCS#12 AuthSafe türü: {oid}',
  secErrP12NoKey: 'Bu PKCS#12 (.p12/.pfx) paketinde özel anahtar bulunamadı.',
  secErrP12NoCert:
    'Bu PKCS#12 (.p12/.pfx) paketinde X.509 sertifikası bulunamadı.',
  secErrImportPkcs8:
    'PKCS#8 özel anahtarı içe aktarılamadı (desteklenen algoritmalar: RSA-2048/3072/4096 ve ECDSA P-256/P-384/P-521).',
  secErrNoRootCaFound:
    'Yüklenen dosyada geçerli bir X.509 Kök CA sertifikası bulunamadı.',
  secErrP12ExportMinLen:
    'En az 4 karakterlik bir PKCS#12 (.p12) dışa aktarma şifresi seçin.',
  secErrInvalidPemStructure:
    'PEM dosyası -----BEGIN CERTIFICATE----- ve -----BEGIN [ENCRYPTED] PRIVATE KEY----- (PKCS#8) bölümlerini içermelidir.',
  secErrPemNeedsPassword:
    'Bu PEM özel anahtarı şifreyle korunuyor. Lütfen şifresini girin.',
  secErrTsaHttp: 'TSA sunucusu HTTP {status} yanıtı döndürdü.',
  secErrTsaInvalidToken:
    'TSA sunucusu geçerli bir RFC 3161 timeStampToken içermeyen yanıt döndürdü.',
  secErrMissingContentsSlot:
    'Serileştirilmiş PDF içinde /Contents imza yer tutucusu bulunamadı.',
  secErrMissingByteRange:
    'Serileştirilmiş PDF içinde /ByteRange işaretçisi bulunamadı.',
  secErrByteRangeOverflow:
    'ByteRange dizesi ayrılan işaretçi genişliğini aştı.',
  secErrInvalidExternalP7s:
    'Harici imza dosyası geçerli bir ASN.1 DER CMS / PKCS#7 SignedData (.p7s) değil.',
  secErrCmsTooLarge:
    'CMS imzası ({sigBytes} B) ayrılan /Contents alanını ({maxBytes} B) aşıyor.',
  secErrAsn1Malformed: 'Geçersiz veya eksik ASN.1 DER yapısı.',

  secUnlockPromptEmptyErr: 'Lütfen belge şifresini girin.',
  secMethodLosslessShort: 'Kayıpsız Şifre Çözme',
  secMethodAesShort: 'AES Şifre Çözme',
  secUnlockPromptWrongErr:
    'Şifre hatalı. Lütfen Kullanıcı veya Sahip şifresini deneyin.',
  secUnlockPromptTitle: 'Şifre Korumalı PDF',
  secUnlockPromptDesc:
    'Bu PDF şifrelenmiştir. Yerel olarak şifresini çözmek ve pullMyDesk’da açmak için Kullanıcı Açılış Şifresini veya Sahip Şifresini girin.',
  secUnlockPromptPwdPlaceholder: 'PDF şifresini girin…',
  secUnlockOpenPdfBtn: 'Kilidi Aç ve PDF’i Aç',
};

export const m5De: M5Dictionary = {
  secClose: 'Schließen',
  secCancelBtn: 'Abbrechen',
  secDecrypting: 'Wird entschlüsselt…',
  secShowPassword: 'Passwort anzeigen',
  secHidePassword: 'Passwort ausblenden',
  secUnknown: 'Unbekannt',
  secResetBtn: 'Zurücksetzen',
  secCopyBtn: 'Kopieren',

  secDefaultOrg: 'pullMyDesk Verifiziert',
  secDefaultSelfCertifiedOrg: 'pullMyDesk Selbstzertifiziert',
  secOrgImportedX509: 'Importierte X.509-Identität',
  secDefaultSignReason: 'Ich genehmige dieses Dokument',
  secFallbackSignReason: 'Dokumentfreigabe',
  secFallbackHwReason: 'Behördliche elektronische Signatur',
  secDefaultSignLocation: 'Lokaler Arbeitsplatz',
  secDefaultHwSigner: 'Behördlicher Smartcard-Signierer',
  secDefaultHwAuthority: 'TÜBİTAK Kamu SM / Deutsche QES / US-PIV',

  secModalTitle: 'PDF-Sicherheit, Verschlüsselung & X.509-Signaturen',
  secModalSubtitle:
    '100 % lokale ISO-32000-1-Passwortverschlüsselung, dauerhaftes Entsperren & kryptografische PKCS#7-/ByteRange-Signatur',
  secTabProtect: 'Passwortschutz & Berechtigungen',
  secTabUnlock: 'Verschlüsseltes PDF entsperren',
  secTabCertificates: 'X.509-Zertifikate & Signieren',

  secProtectCardPasswordsTitle: 'Dokumentpasswörter',
  secProtectCardPasswordsSub: 'Standard-128-Bit-PDF-Verschlüsselung (V=2, R=3)',
  secUserPwdLabel: 'Benutzer-Öffnungspasswort (zum Anzeigen erforderlich)',
  secUserPwdPlaceholder:
    'Leer lassen für freien Zugriff oder Passwort festlegen…',
  secOwnerPwdLabel:
    'Besitzer-Berechtigungspasswort (zum Ändern/Aufheben von Einschränkungen)',
  secOwnerPwdPlaceholder:
    'Entspricht dem Benutzerpasswort, falls leer gelassen…',
  secProtectLocalNote:
    'Verschlüsselt alle Seitenströme, Zeichenketten und eingebetteten Ressourcen lokal auf Ihrem Gerät. Keine Passwörter oder Dateien verlassen jemals Ihren Rechner.',
  secProtectCardPermsTitle: 'Feingranulare Leseberechtigungen',
  secProtectCardPermsSub: 'ISO 32000-1 Tabelle 22 /P-Bitmasken-Durchsetzung',
  secPresetStrict: 'Streng schreibgeschützt',
  secPresetFormsPrint: 'Drucken + Formulare',
  secPresetAllowAll: 'Alle erlauben',
  secPermPrint: 'Drucken erlauben',
  secPermHighResPrint: 'Hochauflösender Druck',
  secPermCopy: 'Kopieren von Text & Grafiken erlauben',
  secPermModify: 'Inhalte bearbeiten erlauben',
  secPermAnnotateForms: 'Formulare ausfüllen & Kommentare erlauben',
  secPermPageAssembly: 'Seiten einfügen / drehen / löschen erlauben',
  secActiveDocumentPrefix: 'Aktives Dokument:',
  secEncryptingBusy: 'PDF wird verschlüsselt…',
  secEncryptDownloadBtn: 'Verschlüsseln & geschütztes PDF laden',
  secSuccessEncrypted:
    '„{fileName}“ ({size}) mit ISO-128-Bit-Standardsicherheit verschlüsselt',
  secErrEnterPassword:
    'Geben Sie mindestens ein Benutzer-Öffnungspasswort oder ein Besitzer-Masterpasswort ein.',
  secErrEncryptFailed: 'Verschlüsselung fehlgeschlagen.',

  secUnlockCardTitle: 'Passwort & Einschränkungen dauerhaft entfernen',
  secUnlockCardSub:
    'Unterstützt verlustfreie 40/128-Bit-Standard-Stream-Entschlüsselung sowie AES-128- und AES-256-geschützte PDFs nach Autorisierung mit Benutzer- oder Besitzerpasswort.',
  secUnlockExternalSelected: 'Externes geschütztes PDF ausgewählt ({size})',
  secUnlockActiveEncrypted:
    'Aktives Arbeitsbereich-PDF enthält ein /Encrypt-Wörterbuch',
  secUnlockActiveDefault:
    'Aktives Arbeitsbereich-PDF (oder passwortgeschützte .pdf-Datei wählen →)',
  secChooseLockedPdfBtn: 'Geschütztes PDF wählen…',
  secUnlockPwdLabel:
    'Benutzer-Öffnungspasswort oder Besitzer-Masterpasswort eingeben',
  secUnlockPwdPlaceholder:
    'Dokumentpasswort (leer lassen bei leerem Benutzerpasswort)…',
  secUnlockFooterMeta:
    'Entfernt /Encrypt-Trailer & entschlüsselt Streams lokal',
  secUnlockDownloadBtn: 'Entsperren & PDF laden',
  secUnlockOpenEditorBtn: 'Entsperren & im Editor öffnen',
  secErrSelectLockedPdf:
    'Bitte wählen Sie eine verschlüsselte PDF-Datei zum Entsperren aus.',
  secMethodLossless: 'Bitgenaue verlustfreie Stream-Entschlüsselung',
  secMethodUniversalAes: 'Universeller AES-Entschlüsseler + Textebene',
  secSuccessUnlockDownload:
    'Dauerhaft entsperrtes „{fileName}“ heruntergeladen ({method}).',
  secToastUnlockDownload: '„{fileName}“ entsperrt & heruntergeladen',
  secErrUnlockFallback:
    'Falsches Passwort — dieses PDF konnte nicht entschlüsselt werden.',

  secSigBannerCountOne: '{count} eingebettete digitale Signatur',
  secSigBannerCountMany: '{count} eingebettete digitale Signaturen',
  secSigBannerTampered:
    'Kryptografische Manipulation oder Prüffehler erkannt!',
  secSigBannerIncremental:
    'Kryptografisch gültig (inkrementelle Änderungen angehängt)',
  secSigBannerVerified:
    'Kryptografisch verifiziert über ASN.1 DER & WebCrypto',
  secPillQesVerified: 'QUALIFIZIERTES eIDAS / QES VERIFIZIERT',
  secPillGovCaVerified: 'BEHÖRDEN-ROOT-CA VERIFIZIERT',
  secPillCryptoVerified: 'KRYPTOGRAFISCH VERIFIZIERT',
  secPillValidModifiedAfter: 'GÜLTIGE REVISION · DANACH GEÄNDERT',
  secPillTamperedInvalid: 'MANIPULIERT / UNGÜLTIGE SIGNATUR',
  secPillUnparseableCms: 'NICHT PARSBARER CMS-INHALT',
  secTrustQesQualified: 'QES Qualifiziert ({root})',
  secTrustGovCaVerified: 'Vertrauenswürdige Root-CA ({root})',
  secTrustFallbackTrustedCa: 'Vertrauenswürdige CA',
  secTrustFallbackGovCa: 'Behörden-CA',
  secTrustLocalTrusted: 'Lokaler Tresor vertraut',
  secTrustCaChainVerified: 'CA-Kette verifiziert ({count})',
  secTrustSelfSigned: 'Selbstsigniertes X.509',
  secTrustExternalIssuer: 'Externer Aussteller (Root-CA importieren)',
  secFallbackEmbeddedSigner: 'Eingebetteter X.509-Signierer',
  secFallbackSignedDoc: 'Signiertes Dokument',
  secChipDigest: '{alg}-Prüfsumme',
  secUnknownAlgorithm: 'Unbekannter Algorithmus',
  secUnsupportedCurve: 'ECDSA (Nicht unterstützte Kurve {curve})',
  secUnknownPublicKey: 'Unbekannter öffentlicher Schlüssel',
  secChipCertExpired: '⚠ Zertifikat abgelaufen',
  secAuditSummaryToggle:
    'X.509-Zertifikat, eIDAS-qcStatements, ASN.1-Prüfsummen & Prüfpfad untersuchen',
  secAuditSubjectDn: 'Inhaber-DN',
  secAuditIssuerDn: 'Aussteller-DN',
  secAuditSerialValidity: 'Seriennr. / Gültigkeit',
  secAuditCertFingerprint: 'Zertifikat-SHA-256-Fingerabdruck',
  secAuditKeyUsageEku: 'KeyUsage / EKU',
  secAuditSubFilterTime: 'SubFilter / CMS-Zeit',
  secAuditComputedDigest: 'Berechnet ({alg})',
  secInvalidRange: 'Ungültiger Bereich',
  secAuditSignedMsgDigest: 'Signierter CMS-messageDigest',

  secSigSummaryTrustQualified: ' · Qualifiziert ({root})',
  secSigSummaryTrustRoot: ' · Vertrauenswürdige Root-CA ({root})',
  secSigSummaryValid:
    'Kryptografisch verifiziert ({padesLevel}, {sigAlg}, {pubKey}{trustSuffix}) — Dokument unverändert.',
  secSigSummaryIncremental:
    'Für signierte Revision kryptografisch gültig ({padesLevel}, {sigAlg}{trustSuffix}), nachträglich inkrementell ergänzt.',
  secSigSummaryTamperedDigest:
    'MANIPULIERT: PDF-Bytes stimmen nicht mehr mit dem signierten {digestAlg}-messageDigest überein!',
  secSigSummaryTamperedSig:
    'UNGÜLTIGE SIGNATUR: Öffentliche Schlüsselprüfung ({sigAlg}) fehlgeschlagen!',
  secSigSummaryInvalidByteRange:
    'Ungültige /ByteRange-Positionen im Signaturwörterbuch.',
  secSigSummaryMissingCms:
    'ASN.1-DER-CMS-Nutzlast konnte nicht aus /Contents extrahiert werden.',
  secSigSummaryParseError:
    'ASN.1-CMS-Nutzlast konnte nicht geprüft werden: {reason}',
  secCmsVerifiedFallback: 'CMS verifiziert',

  secChkPrefixPass: 'OK:',
  secChkPrefixFail: 'FEHLER:',
  secChkPrefixWarn: 'WARNUNG:',
  secChkPrefixInfo: 'INFORMATION:',
  secChkPrefixNote: 'HINWEIS:',
  secChkByteRangeOutOfBounds:
    '/ByteRange-Positionen liegen außerhalb der Dokumentgrenzen.',
  secChkByteRangeFull:
    '/ByteRange deckt 100 % der PDF-Bytes außerhalb von /Contents ab.',
  secChkByteRangeIncremental:
    '/ByteRange deckt {covered} von {total} Bytes ab (inkrementelle Aktualisierung nach Signatur angehängt).',
  secChkMissingCms: 'Fehlende oder leere PKCS#7-Nutzlast in /Contents.',
  secChkParsedCmsOne:
    'ASN.1 DER CMS SignedData geparst ({count} eingebettetes X.509-Zertifikat).',
  secChkParsedCmsMany:
    'ASN.1 DER CMS SignedData geparst ({count} eingebettete X.509-Zertifikate).',
  secChkSigningCertV2:
    'Authentifiziertes Attribut ETSI PAdES signingCertificateV2 (RFC 5035) vorhanden.',
  secChkRfc3161Tsa:
    'RFC-3161-Zeitstempeltoken (PAdES-B-T) in unsignedAttrs vorhanden.',
  secChkQcStatements: 'eIDAS-qcStatements erkannt — {qcType}{sscd}.',
  secChkQcSeal: 'QSeal (Qualifiziertes elektronisches Siegel)',
  secChkQcQes: 'QES (Qualifizierte elektronische Signatur)',
  secChkQcSscdSuffix: ' + Hardware-QSCD / Smartcard',
  secChkDigestMatch:
    'Dokument-{alg} stimmt Byte für Byte mit dem authentifizierten CMS-messageDigest überein.',
  secChkDigestMismatch:
    'Dokument-{alg} stimmt NICHT mit dem CMS-messageDigest überein — PDF-Bytes wurden nach dem Signieren verändert!',
  secChkSigVerified:
    'Kryptografische Signatur ({sigAlg}) gegen {pubKey}-X.509-SPKI verifiziert.',
  secChkSigFailed:
    'Kryptografische Signaturprüfung ({sigAlg}) FEHLGESCHLAGEN!',
  secChkSelfSignedPass:
    'Selbstsignierte X.509-Zertifikatsignatur verifiziert.',
  secChkSelfSignedFail:
    'Prüfung der X.509-Selbstsignatur fehlgeschlagen.',
  secChkChainRootOne:
    '{links} X.509-Kettenverknüpfung kryptografisch an vertrauenswürdige Root-CA „{root}“ verankert.',
  secChkChainRootMany:
    '{links} X.509-Kettenverknüpfungen kryptografisch an vertrauenswürdige Root-CA „{root}“ verankert.',
  secChkChainEmbeddedOne:
    '{links} eingebettete X.509-Zertifikatskettenverknüpfung verifiziert (Aussteller-Root-CA für behördlichen Vertrauensanker importieren).',
  secChkChainEmbeddedMany:
    '{links} eingebettete X.509-Zertifikatskettenverknüpfungen verifiziert (Aussteller-Root-CA für behördlichen Vertrauensanker importieren).',
  secChkExternalIssuerInfo:
    'Externes Aussteller-CA-Zertifikat nicht eingebettet oder im vertrauenswürdigen Behörden-Root-Speicher importiert (Blattsignatur direkt geprüft).',
  secChkChainFailed:
    'Kryptografische Prüfung der X.509-Zertifikatskette fehlgeschlagen.',
  secChkCertExpiredOn: 'Signaturzertifikat ist am {date} abgelaufen.',

  secGovHintTrMaliMuhur: 'TR · Mali Mühür / Kamu SM (5070)',
  secGovHintTrEimza: 'TR · e-İmza / BTK-qualifizierte CA (5070)',
  secGovHintDeGov: 'DE · Deutsche eIDAS- / Behörden-CA',
  secGovHintEuQtsp: 'EU · Qualifizierter eIDAS-Vertrauensdiensteanbieter',
  secGovHintUsFpki: 'US · Federal PKI / PIV-CAC-Behörden-CA',
  secGovHintUkGov: 'UK · Britische Behörden-PKI',
  secGovHintEidasQseal: 'Qualifiziertes elektronisches eIDAS-Siegel (QSeal)',
  secGovHintEidasQesSscd: 'Qualifizierte eIDAS-Signatur (QES / Hardware-QSCD)',
  secGovHintEidasQes: 'Qualifizierte elektronische eIDAS-Signatur (QES)',

  secKuDigitalSig: 'Digitale Signatur',
  secKuContentCommitment: 'Unbestreitbarkeit (Non-Repudiation)',
  secKuKeyEncipherment: 'Schlüsselverschlüsselung',
  secKuDataEncipherment: 'Datenverschlüsselung',
  secKuKeyAgreement: 'Schlüsselvereinbarung',
  secKuCertSign: 'Zertifikatsignatur',
  secKuCrlSign: 'CRL-Signatur',
  secKuEncipherOnly: 'Nur Verschlüsseln',
  secKuDecipherOnly: 'Nur Entschlüsseln',
  secEkuServerAuth: 'Server-Authentifizierung',
  secEkuClientAuth: 'Client-Authentifizierung',
  secEkuCodeSigning: 'Code-Signatur',
  secEkuEmailProtection: 'E-Mail-Schutz',
  secEkuRfc3161Tsa: 'RFC-3161-Zeitstempel',
  secEkuOcspSigning: 'OCSP-Signatur',
  secEkuDocSigning: 'Dokumentsignatur',
  secEkuAdobeTrust: 'Adobe Authentic Documents Trust',
  secEkuSmartCardLogon: 'Smartcard-Anmeldung',
  secEkuPkinitClientAuth: 'PKINIT-Client-Authentifizierung',

  secVaultLockedTitle:
    'Verschlüsselter Zertifikats- & Privatschlüssel-Tresor ist gesperrt',
  secVaultLockedDesc:
    'Geben Sie Ihre Master-Tresor-Passphrase (PBKDF2-SHA256 210K + AES-256-GCM) ein, um Ihre behördlichen .p12/.pfx-Schlüssel und vertrauenswürdigen Root-CAs zu entschlüsseln.',
  secVaultPwdPlaceholder: 'Master-Tresor-Passphrase eingeben…',
  secUnlockKeystoreBtn: 'Schlüsselspeicher entsperren',
  secSuccessKeystoreUnlocked:
    'AES-256-GCM-verschlüsselter Schlüsselspeicher im Arbeitsspeicher entsperrt.',
  secErrVaultPassphrase: 'Falsche Master-Tresor-Passphrase.',
  secKeystoreTitle: 'Verschlüsselte X.509- & Behördenidentitäten',
  secKeystoreSub:
    'AES-256-GCM ruhend verschlüsselt · RSA & ECDSA · .p12/.pfx/.pem',
  secImportP12Title:
    'Passwortgeschütztes Behörden- / eIDAS- / ELSTER- / Kamu-SM- / AATL-.p12- oder -.pfx-Zertifikat importieren',
  secImportP12Btn: '.P12 / .PFX importieren',
  secImportPemTitle:
    'PEM-Paket importieren (unverschlüsselt oder verschlüsseltes PKCS#8 + CA-Kette)',
  secNewCertBtn: 'Neu',
  secDecryptFileBanner: '{fileName} entschlüsseln ({format})',
  secFormatEncryptedPem: 'Verschlüsseltes PKCS#8-PEM',
  secFormatPkcs12: 'RFC 7292 PKCS#12 / PFX',
  secContainerPwdPlaceholder:
    'Container-Passwort (leer lassen, falls keins)…',
  secDecryptSaveBtn: 'Entschlüsseln & speichern',
  secFieldCnLabel: 'Signierer-Name / Common Name (CN) *',
  secFieldCnPlaceholder: 'z. B. Dr. Lukas Weber',
  secFieldOrgLabel: 'Organisation (O)',
  secFieldOrgPlaceholder: 'Unternehmen oder Selbstzertifiziert',
  secFieldEmailLabel: 'E-Mail-Adresse',
  secFieldEmailPlaceholder: 'signatur@beispiel.de',
  secFieldCountryAlgLabel: 'Land & Schlüsselalgorithmus',
  secGeneratingKey: 'Schlüssel wird erzeugt…',
  secGenerateCertBtn: '{alg}-X.509-Zertifikat erzeugen',
  secCertListEmpty:
    'Importieren Sie eine behördliche .p12/.pfx-Datei (ELSTER, D-Trust, Kamu SM, AATL) oder ein .pem-Paket, erzeugen Sie oben eine Identität oder erstellen Sie unten eine 2-stufige QES-Sandbox-Testkette.',
  secCertChainChip: 'Kette ({count})',
  secCertIssuerCa: 'Aussteller-CA: {issuer}',
  secCertValidityFallback: 'Zertifikatsgültigkeit',
  secExportP12PwdPlaceholder: '.p12-Exportpasswort (mind. 4 Zeichen)',
  secSaveP12Btn: '.p12 speichern',
  secExportP12Title:
    'Passwortgeschütztes RFC-7292-.p12-Paket exportieren (Blatt + Kette + Schlüssel)',
  secExportPemTitle: 'Portables .pem-Paket exportieren',
  secDeleteIdentityTitle: 'Identität löschen',
  secErrEnterCn:
    'Bitte geben Sie einen vollständigen Signierer-Namen / Common Name (CN) ein.',
  secSuccessCertGenerated:
    '{alg}-X.509-v3-Zertifikat für „{commonName}“ erzeugt (AES-256-GCM-verschlüsselt gespeichert).',
  secErrCertGenerateFailed: 'X.509-Zertifikat konnte nicht erzeugt werden.',
  secSuccessSandboxCreated:
    '2-stufige Sandbox-Root-CA „{rootLabel}“ + qualifiziertes Blatt „{commonName}“ (mit ETSI-qcStatements) erstellt — bereit für Offline-PAdES-B-Testsignaturen & Root-Prüfung!',
  secErrSandboxFailed: 'Sandbox-CA-Kette konnte nicht erstellt werden.',
  secToastPemExported: 'X.509-PEM-Paket für „{commonName}“ exportiert',
  secToastP12Exported:
    'Passwortgeschütztes PKCS#12 (.p12) für „{commonName}“ exportiert',
  secErrP12ExportFailed: 'PKCS#12-Export fehlgeschlagen.',
  secSuccessPemImported:
    'X.509-Identität „{commonName}“ importiert ({alg}, ruhend verschlüsselt).',
  secErrInvalidPem: 'Ungültiges PEM-Zertifikatspaket.',
  secSuccessKeyImported:
    '„{commonName}“ ({alg}) importiert und AES-256-GCM-verschlüsselt im Tresor gesichert.',
  secSuccessKeyImportedWithChainOne:
    '„{commonName}“ ({alg} + {chainCount} CA-Kettenzertifikat) importiert und AES-256-GCM-verschlüsselt im Tresor gesichert.',
  secSuccessKeyImportedWithChainMany:
    '„{commonName}“ ({alg} + {chainCount} CA-Kettenzertifikate) importiert und AES-256-GCM-verschlüsselt im Tresor gesichert.',
  secErrDecryptContainer:
    'Zertifikatscontainer konnte nicht entschlüsselt werden.',

  secModeCertSign: 'Zertifikat / .P12 signieren',
  secModeHardwareToken: 'Smartcard / USB e-İmza (.p7s)',
  secSigStandardLabel: 'PDF-Signaturstandard',
  secSigStdPadesOpt:
    'ETSI PAdES-B (/ETSI.CAdES.detached — EU eIDAS / TR 5070 / Behörden)',
  secSigStdPkcs7Opt: 'Adobe PKCS#7 (/adbe.pkcs7.detached — Universell)',
  secPageSealPosLabel: 'Zielseite & Siegelposition',
  secPageShortOpt: 'S. {page}',
  secSealPosBottomRight: 'Unten rechts',
  secSealPosBottomLeft: 'Unten links',
  secSealPosTopRight: 'Oben rechts',
  secSignReasonLabel: 'Signaturgrund',
  secSignReasonPlaceholder: 'z. B. Genehmigte amtliche Einreichung…',
  secSignLocationLabel: 'Ort',
  secSignLocationPlaceholder: 'z. B. Berlin, DE / Wien, AT',
  secTsaUrlLabel:
    'Optionale RFC-3161-TSA-URL (PAdES-B-T — leer = 100 % offline)',
  secTsaUrlPlaceholder:
    'Für Offline-PAdES-B-B leer lassen (oder z. B. https://freetsa.org/tsr)',
  secVisibleSealLabel:
    'Sichtbares manipulationssicheres X.509- / Behördensiegel anbringen',
  secSealBadgeQes: 'QUALIFIZIERTE ELEKTRONISCHE SIGNATUR (eIDAS / PAdES-B)',
  secSealBadgePades: 'DIGITALE ETSI-PAdES-B-SIGNATUR',
  secSealBadgePkcs7: 'DIGITAL SIGNIERT (PKCS#7 / X.509)',
  secSealPreviewSigner: 'Signierer: {name}',
  secSealPreviewCa: 'CA: {ca}',
  secSealPreviewReason: 'Grund: {reason}',
  secSealPreviewFp: 'SHA-256-Fingerabdruck: {fp}',
  secHwTokenDesc:
    'Für nicht exportierbare USB-Tokens & Smartcards (TR e-İmza AKİS / Mali Mühür, DE D-Trust / nPA / DATEV, US DoD CAC / PIV): gesperrten /ByteRange vorbereiten, mit Ihrer Karten-Middleware signieren und die erzeugte .p7s-CMS-Signatur unten einfügen.',
  secHwCardholderLabel: 'Karteninhabername (für Siegel)',
  secHwAuthorityLabel: 'Bezeichnung des Ausstellers',
  secHwStep1Btn: 'Schritt 1: Gesperrten /ByteRange & Hash vorbereiten',
  secHwDigestLabel: 'SHA-256-Hash:',
  secHwDigestCopiedToast: 'Exakter ByteRange-SHA-256-Hash kopiert!',
  secHwDownloadRangeBtn: '.byterange.bin laden',
  secHwStep2Btn: 'Schritt 2: Signierte .p7s / .sig einfügen',
  secErrSelectCertFirst:
    'Erstellen oder importieren Sie zuerst ein X.509- / behördliches .p12/.pfx-Signaturzertifikat.',
  secSuccessSignedDownload:
    'Kryptografisch signiert ({profile}) & „{fileName}“ ({size}) heruntergeladen',
  secSuccessSignedWorkspace:
    '{profile}-Signatur von „{commonName}“ auf das aktuelle Arbeitsbereich-Dokument angewendet.',
  secErrSignFailed: 'Kryptografisches Signieren fehlgeschlagen.',
  secSuccessHwPrepared:
    'Gesperrte /ByteRange-Nutzlast vorbereitet! Laden Sie signed-range.bin herunter oder kopieren Sie den SHA-256-Hash, signieren Sie ihn mit Ihrer USB-e-İmza-/Smartcard-Middleware und laden Sie die erzeugte .p7s/.sig-Datei unten hoch.',
  secErrHwPrepareFailed:
    'Hardware-Token-Nutzlast konnte nicht vorbereitet werden.',
  secSuccessHwInjected:
    'Externe Smartcard-CMS-Signatur (.p7s) eingefügt & „{fileName}“ verifiziert ({summary}).',
  secToastHwSigned: 'PDF mit externer Smartcard-CMS-Signatur (.p7s) signiert!',
  secErrHwInjectFailed:
    'Externe .p7s-Signatur konnte nicht eingefügt werden.',
  secFooterHwMode:
    'Hardware-Smartcard- / USB-e-İmza-Modus mit zweistufiger CMS-Signatur (.p7s)',
  secFooterSigningAs: 'Signieren ({profile}) als {name} ({alg})',
  secFooterNoCert:
    'Importieren Sie eine .p12/.pfx/.pem-Identität oder erstellen Sie ein lokales Zertifikat zum Signieren',
  secSignWorkspaceTitle:
    'Digitale Signatur in aktuelles Arbeitsbereich-Dokument einbetten',
  secSignWorkspaceBtn: 'Im Arbeitsbereich signieren',
  secSignDownloadTitle:
    'Kryptografisch signieren und manipulationssicheres End-PDF laden',
  secSigningPdf: 'PDF wird signiert…',
  secSignDownloadBtn: 'Signieren & End-PDF laden',

  secRootsTitle: 'Vertrauenswürdige Behörden- & eIDAS-Root-CAs ({count})',
  secRootsDesc:
    'Importieren Sie offizielle nationale Root-CA-Zertifikate (.cer / .crt / .pem), um behördlich signierte PDFs 100 % offline kryptografisch zu prüfen.',
  secRootRegionTitle: 'Regionskennzeichen für importierte Root-CA',
  secRegionTr: 'TR · Türkei',
  secRegionDe: 'DE · Deutschland',
  secRegionEu: 'EU · eIDAS',
  secRegionUs: 'US · Federal PKI',
  secRegionUk: 'UK · Behörden',
  secRegionCh: 'CH · Schweiz',
  secRegionGlobal: 'Global / AATL',
  secImportRootCaBtn: 'Root-CA importieren (.cer/.pem)',
  secRootMetaLine: '{org} · Fingerabdruck: {fp}…',
  secRootSandboxTag: 'SANDBOX-TEST',
  secRemoveRootCaTitle: 'Vertrauenswürdige Root-CA entfernen',
  secSuccessRootCaAddedOne:
    '{count} vertrauenswürdiges Behörden-Root-CA-Zertifikat hinzugefügt ({subjectCn}).',
  secSuccessRootCaAddedMany:
    '{count} vertrauenswürdige Behörden-Root-CA-Zertifikate hinzugefügt ({subjectCn}).',
  secErrParseRootCa:
    'Root-CA-Zertifikatsdatei konnte nicht geparst werden.',
  secGovCatTrTitle: 'Türkei e-İmza & Mali Mühür (NES)',
  secGovCatTrLaw: 'Gesetz Nr. 5070 (TR) · ETSI PAdES-B',
  secGovCatTrFmt:
    'USB-Token (AKİS / PKCS#11 → .p7s) oder .p12/.pfx + Kamu-SM-Root .cer',
  secGovCatDeTitle: 'Deutschland / DACH Qualifizierte Signatur (QES) & ELSTER',
  secGovCatDeLaw: 'EU-eIDAS (910/2014) · BNetzA · ETSI PAdES-B',
  secGovCatDeFmt:
    '.pfx/.p12 (ELSTER / D-Trust / DATEV) oder Smartcard (.p7s) + Root .crt',
  secGovCatEuTitle: 'EU eIDAS QES / QSeal (FR, AT, ES, CH, IT)',
  secGovCatEuFmt:
    '.p12/.pfx (ECDSA / RSA + vollständige Kette) oder Smartcard .p7s + QTSP-Root .pem',
  secGovCatUsTitle: 'US Federal PKI, PIV / DoD CAC & Adobe AATL',
  secGovCatUsFmt:
    'Smartcard (PIV/CAC → .p7s) oder AATL .p12/.pfx + Federal-Common-Policy-Root .cer',
  secSandboxBtnTitle:
    'Erstellt eine klar markierte SANDBOX-Root-CA + qualifizierte Blattkette für vollständige Offline-Tests von PAdES-B + QES',
  secCreateSandboxChainBtn: 'Sandbox-Test-CA-Kette erstellen',

  secErrVaultLocked:
    'Signatur- & Zertifikatstresor ist gesperrt. Geben Sie Ihre Master-Passphrase zum Entsperren ein.',
  secErrVaultMinLen:
    'Die Master-Tresor-Passphrase muss mindestens 6 Zeichen lang sein.',
  secErrP12WrongPassword:
    'Entschlüsselte Blocklänge ungültig (falsches PKCS#12-Passwort?).',
  secErrP12InvalidPadding:
    'Ungültiges PKCS#7-Padding (falsches Passwort oder nicht unterstützte Chiffre).',
  secErrP12CorruptPadding: 'Beschädigtes PKCS#7-Padding (falsches Passwort).',
  secErrP12InvalidBlock: 'Ungültige 3DES-CBC-Ciphertext-Blocklänge.',
  secErrP12InvalidRc2: 'Ungültige RC2-CBC-Ciphertext-Länge.',
  secErrUnsupportedPbes2Kdf: 'Nicht unterstützte PBES2-KDF-OID: {oid}',
  secErrPbes2WrongPwd:
    'PBES2-AES-CBC-Nutzlast konnte nicht entschlüsselt werden — falsches Passwort.',
  secErrUnsupportedPbes2Cipher:
    'Nicht unterstützte PBES2-Verschlüsselungs-OID: {oid}',
  secErrUnsupportedPkcsOid:
    'Nicht unterstützte PKCS#12- / PKCS#8-Verschlüsselungs-OID: {oid}',
  secErrMalformedEncKey: 'Fehlerhafte EncryptedPrivateKeyInfo-ASN.1-Struktur.',
  secErrInvalidP12File: 'Keine gültige ASN.1-PKCS#12-Datei (.p12 / .pfx).',
  secErrMalformedAuthSafe: 'Fehlerhafte PKCS#12-AuthSafe-ContentInfo.',
  secErrUnsupportedAuthSafe: 'Nicht unterstützter PKCS#12-AuthSafe-Typ: {oid}',
  secErrP12NoKey:
    'Kein privater Schlüssel in diesem PKCS#12-Container (.p12/.pfx) gefunden.',
  secErrP12NoCert:
    'Kein X.509-Zertifikat in diesem PKCS#12-Container (.p12/.pfx) gefunden.',
  secErrImportPkcs8:
    'Privater PKCS#8-Schlüssel konnte nicht importiert werden (unterstützt: RSA-2048/3072/4096 und ECDSA P-256/P-384/P-521).',
  secErrNoRootCaFound:
    'Kein gültiges X.509-Root-CA-Zertifikat in der hochgeladenen Datei gefunden.',
  secErrP12ExportMinLen:
    'Wählen Sie ein PKCS#12-(.p12)-Exportpasswort mit mindestens 4 Zeichen.',
  secErrInvalidPemStructure:
    'PEM-Datei muss -----BEGIN CERTIFICATE----- und -----BEGIN [ENCRYPTED] PRIVATE KEY----- (PKCS#8) enthalten.',
  secErrPemNeedsPassword:
    'Dieser private PEM-Schlüssel ist passwortgeschützt. Bitte geben Sie das Passwort ein.',
  secErrTsaHttp: 'TSA-Server antwortete mit HTTP {status}.',
  secErrTsaInvalidToken:
    'TSA-Server hat eine Antwort ohne gültiges RFC-3161-timeStampToken geliefert.',
  secErrMissingContentsSlot:
    '/Contents-Signaturplatzhalter im serialisierten PDF nicht gefunden.',
  secErrMissingByteRange:
    '/ByteRange-Platzhalter im serialisierten PDF nicht gefunden.',
  secErrByteRangeOverflow:
    'ByteRange-Zeichenkette überschreitet reservierte Platzhalterbreite.',
  secErrInvalidExternalP7s:
    'Externe Signaturdatei ist kein gültiges ASN.1 DER CMS / PKCS#7 SignedData (.p7s).',
  secErrCmsTooLarge:
    'CMS-Signatur ({sigBytes} B) überschreitet reservierten /Contents-Bereich ({maxBytes} B).',
  secErrAsn1Malformed: 'Ungültige oder abgeschnittene ASN.1-DER-Struktur.',

  secUnlockPromptEmptyErr: 'Bitte geben Sie das Dokumentpasswort ein.',
  secMethodLosslessShort: 'Verlustfreie Entschlüsselung',
  secMethodAesShort: 'AES-Entschlüsselung',
  secUnlockPromptWrongErr:
    'Falsches Passwort. Bitte versuchen Sie das Benutzer- oder Besitzerpasswort.',
  secUnlockPromptTitle: 'Passwortgeschütztes PDF',
  secUnlockPromptDesc:
    'Dieses PDF ist verschlüsselt. Geben Sie das Benutzer-Öffnungspasswort oder Besitzerpasswort ein, um es lokal zu entschlüsseln und in pullMyDesk zu öffnen.',
  secUnlockPromptPwdPlaceholder: 'PDF-Passwort eingeben…',
  secUnlockOpenPdfBtn: 'Entsperren & PDF öffnen',
};
