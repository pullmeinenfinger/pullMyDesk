export interface M2Dictionary {
  // WorkspaceErrorBoundary (err*)
  errUnexpected: string;
  errBoundaryHeading: string;
  errBoundaryBody: string;
  errTechnicalDetails: string;
  errRecoverRetry: string;
  errReturnOverview: string;
  errLoadingStudio: string;

  // RedactionOverlay (redact*)
  redactSearchPlaceholder: string;
  redactMarkAll: string;
  redactAutoFindPii: string;
  redactPiiEmails: string;
  redactPiiPhones: string;
  redactPiiAmounts: string;
  redactBlackout: string;
  redactWhiteout: string;
  redactStampPlaceholder: string;
  redactStampTitle: string;
  redactDragHint: string;
  redactMarkSingular: string;
  redactMarkPlural: string;
  redactClear: string;
  redactBurnTitle: string;
  redactBurnBtn: string;
  redactZoneMarkedTitle: string;
  redactRemoveMarkTitle: string;

  // SignatureCreatorModal (sigModal*)
  sigModalInkMidnight: string;
  sigModalInkRoyalBlue: string;
  sigModalInkCrimson: string;
  sigModalDefaultName: string;
  sigModalSavedDefaultName: string;
  sigModalErrNoInk: string;
  sigModalErrReadImage: string;
  sigModalErrDrawFirst: string;
  sigModalErrEnterName: string;
  sigModalErrChooseImage: string;
  sigModalErrGenerate: string;
  sigModalTitle: string;
  sigModalCloseTitle: string;
  sigModalTabDraw: string;
  sigModalTabType: string;
  sigModalTabUpload: string;
  sigModalLabelField: string;
  sigModalLabelPlaceholder: string;
  sigModalInkColor: string;
  sigModalClearPad: string;
  sigModalTypePlaceholder: string;
  sigModalFontCursive: string;
  sigModalFontSerif: string;
  sigModalFontMono: string;
  sigModalTypePreview: string;
  sigModalUploadHint: string;
  sigModalUploadPreviewAlt: string;
  sigModalPrivacyNote: string;
  sigModalCancel: string;
  sigModalSaveBtn: string;

  // SignatureVaultPanel (sigVault*)
  sigVaultTitle: string;
  sigVaultClosePanelTitle: string;
  sigVaultEncryptedAtRest: string;
  sigVaultLockNowTitle: string;
  sigVaultLockBtn: string;
  sigVaultSubDeviceKey: string;
  sigVaultSubPassphraseUnlocked: string;
  sigVaultSubPassphraseLocked: string;
  sigVaultSetPassphraseBtn: string;
  sigVaultSwitchDeviceKeyBtn: string;
  sigVaultNewPassphrasePlaceholder: string;
  sigVaultConfirmPassphrasePlaceholder: string;
  sigVaultReencrypting: string;
  sigVaultEncryptWithPassphraseBtn: string;
  sigVaultCurrentPassphrasePlaceholder: string;
  sigVaultUpdating: string;
  sigVaultConfirmDeviceKeyBtn: string;
  sigVaultLockedTitle: string;
  sigVaultLockedDesc: string;
  sigVaultUnlockPlaceholder: string;
  sigVaultDecrypting: string;
  sigVaultUnlockBtn: string;
  sigVaultSubtitle: string;
  sigVaultNewSigBtn: string;
  sigVaultGovSignTitle: string;
  sigVaultGovSignBtn: string;
  sigVaultAntiCopyTitle: string;
  sigVaultPresetNotary: string;
  sigVaultPresetGuilloche: string;
  sigVaultPresetForensic: string;
  sigVaultPurposePlaceholder: string;
  sigVaultFuseRasterLabel: string;
  sigVaultInspectTitle: string;
  sigVaultInspectBtn: string;
  sigVaultForensicVerified: string;
  sigVaultForensicCrcMismatch: string;
  sigVaultForensicUnknownDoc: string;
  sigVaultForensicDoc: string;
  sigVaultForensicHashDate: string;
  sigVaultForensicPurpose: string;
  sigVaultForensicNone: string;
  sigVaultPlacedOne: string;
  sigVaultPlacedMany: string;
  sigVaultFlattenAllBtn: string;
  sigVaultEmptyTitle: string;
  sigVaultEmptyDesc: string;
  sigVaultPlaceTitle: string;
  sigVaultClickToPlace: string;
  sigVaultDeleteTitle: string;
  sigVaultSyncTitle: string;
  sigVaultBackupTitle: string;
  sigVaultBackupBtn: string;
  sigVaultRestoreTitle: string;
  sigVaultRestoreBtn: string;
  sigVaultSyncPassphrasePlaceholder: string;
  sigVaultEncryptSaveBtn: string;
  sigVaultChooseDecryptBtn: string;
  sigVaultSyncExported: string;
  sigVaultSyncImportedOne: string;
  sigVaultSyncImportedMany: string;
  sigVaultMsgEnabledPassphrase: string;
  sigVaultMsgSwitchedDeviceKey: string;
  sigVaultErrPassphraseMin4: string;
  sigVaultErrPassphraseMin6: string;
  sigVaultErrPassphraseMismatch: string;
  sigVaultErrExportFailed: string;
  sigVaultErrInvalidFormat: string;
  sigVaultErrBadHeader: string;
  sigVaultErrMalformedPayload: string;
  sigVaultErrDecryptFailed: string;
  sigVaultErrIncorrectPassphrase: string;
  sigVaultErrEnableLock: string;
  sigVaultErrIncorrectCurrentPassphrase: string;

  // MeasurementOverlay (measure*)
  measureToolCalibrate: string;
  measureToolCalibrateTitle: string;
  measureToolLength: string;
  measureToolLengthTitle: string;
  measureToolArea: string;
  measureToolAreaTitle: string;
  measureToolPath: string;
  measureToolPathTitle: string;
  measureToolAngle: string;
  measureToolAngleTitle: string;
  measureToolCount: string;
  measureToolCountTitle: string;
  measureScalePresetTitle: string;
  measureScaleCustomLabel: string;
  measureScaleGroupMetric: string;
  measureScaleGroupImperial: string;
  measureScalePreset1to100: string;
  measureScalePreset1to50: string;
  measureScalePreset1to200: string;
  measureScalePreset1to500: string;
  measureScalePreset1to20: string;
  measureScalePreset1to1Mm: string;
  measureScalePresetQuarterIn: string;
  measureScalePresetEighthIn: string;
  measureScalePresetHalfIn: string;
  measureScalePresetOneIn10Ft: string;
  measureScalePreset1to1In: string;
  measureUnitSelectTitle: string;
  measureAllPagesBtn: string;
  measureAllPagesTitle: string;
  measureCountCatSelectTitle: string;
  measureCatOutlets: string;
  measureCatLights: string;
  measureCatDoors: string;
  measureCatWindows: string;
  measureCatSprinklers: string;
  measureCatFixtures: string;
  measureNewCatPlaceholder: string;
  measureNewCatBtn: string;
  measureNewCatTitle: string;
  measureMarkupColorTitle: string;
  measureTakeoffBtn: string;
  measureTakeoffBtnTitle: string;
  measureExportCsvTitle: string;
  measureExportXlsxTitle: string;
  measureClearPageTitle: string;
  measureBurnPdfBtn: string;
  measureBurnPdfTitle: string;
  measureHudRefSpan: string;
  measureHudPathPreview: string;
  measurePinTitle: string;
  measureOrthoBadge: string;
  measureFinishArea: string;
  measureFinishPath: string;
  measureCancel: string;
  measureCalPopoverTitle: string;
  measureCalApplyPage: string;
  measureCalAllPages: string;
  measureClose: string;
  measureDefaultRoomLabel: string;
  measureDefaultPathLabel: string;
  measureDefaultDimLabel: string;
  measureDefaultAngleLabel: string;
  measureTakeoffHeading: string;
  measureCountTalliesHeading: string;
  measureActivateCatTitle: string;
  measureGeometryTotalsHeading: string;
  measureTotalAreaLabel: string;
  measureTotalLinearLabel: string;
  measureTakeoffEmpty: string;
  measurePageShort: string;
  measureDeleteItemTitle: string;
  measureTakeoffExportCsv: string;
  measureTakeoffExportXlsx: string;
  measureToastExportCsv: string;
  measureToastExportXlsx: string;

  // QrStudioModal (qr*)
  qrTitle: string;
  qrSubtitle: string;
  qrClose: string;
  qrDefaultCaption: string;
  qrTabUrl: string;
  qrTabDocId: string;
  qrTabWifi: string;
  qrTabVcard: string;
  qrTabText: string;
  qrFieldTargetUrl: string;
  qrFieldDocRef: string;
  qrFieldPlainText: string;
  qrPayloadPlaceholder: string;
  qrWifiSsidLabel: string;
  qrWifiSecurityLabel: string;
  qrWifiSecurityOpen: string;
  qrWifiPasswordLabel: string;
  qrVcardFullName: string;
  qrVcardOrg: string;
  qrVcardPhone: string;
  qrVcardEmail: string;
  qrStampPositionLabel: string;
  qrPosBottomRight: string;
  qrPosBottomLeft: string;
  qrPosTopRight: string;
  qrPosTopLeft: string;
  qrPosCenter: string;
  qrTargetPagesLabel: string;
  qrScopeCurrentPage: string;
  qrScopeFirstPage: string;
  qrScopeLastPage: string;
  qrScopeSelectedPages: string;
  qrScopeAllPages: string;
  qrPhysicalSizeLabel: string;
  qrPageMarginLabel: string;
  qrEccLabel: string;
  qrEccLow: string;
  qrEccMedium: string;
  qrEccQuartile: string;
  qrEccHigh: string;
  qrModuleColorLabel: string;
  qrCaptionLabel: string;
  qrCaptionPlaceholder: string;
  qrWhiteBackdropLabel: string;
  qrPreviewHeading: string;
  qrPreviewMeta: string;
  qrPreviewEmpty: string;
  qrPreviewTip: string;
  qrPayloadLength: string;
  qrDraggableLabel: string;
  qrPlaceDraggableBtn: string;
  qrPlaceDraggableTitle: string;
  qrStampBtn: string;
  qrStampingBtn: string;
  qrErrPayloadTooLong: string;
  qrErrStampFailed: string;
  qrStampedSummaryOne: string;
  qrStampedSummaryMany: string;
  qrStampedSuccess: string;
  qrToastExportSvg: string;
  qrToastExportPng: string;

  // DirectEditOverlay (directEdit*)
  directEditErrInvalidImage: string;
  directEditDefaultTextBlock: string;
  directEditUndoRedoGroup: string;
  directEditUndo: string;
  directEditUndoWithSteps: string;
  directEditRedo: string;
  directEditInspecting: string;
  directEditPendingOne: string;
  directEditPendingMany: string;
  directEditCloseInspector: string;
  directEditFontSans: string;
  directEditFontSerif: string;
  directEditFontMono: string;
  directEditSizePt: string;
  directEditColor: string;
  directEditBold: string;
  directEditItalic: string;
  directEditAlignTextLeft: string;
  directEditAlignTextCenter: string;
  directEditAlignTextRight: string;
  directEditImageHeading: string;
  directEditReplaceImage: string;
  directEditShapeFill: string;
  directEditShapeBorder: string;
  directEditAlignLeftEdges: string;
  directEditAlignPageLeft: string;
  directEditAlignCenterH: string;
  directEditCenterHorizontally: string;
  directEditAlignRightEdges: string;
  directEditAlignPageRight: string;
  directEditAlignTopEdges: string;
  directEditAlignPageTop: string;
  directEditAlignCenterV: string;
  directEditCenterVertically: string;
  directEditAlignBottomEdges: string;
  directEditAlignPageBottom: string;
  directEditMatchWidth: string;
  directEditMatchHeight: string;
  directEditDistributeH: string;
  directEditDistributeV: string;
  directEditOpacity: string;
  directEditRotate90: string;
  directEditBringToFront: string;
  directEditSendToBack: string;
  directEditDuplicate: string;
  directEditDelete: string;
  directEditVectorAlt: string;
  directEditQuickEditText: string;
  directEditResizeImageTitle: string;
  directEditResizeBoxTitle: string;

  // FormBuilderOverlay (form*)
  formInkBlack: string;
  formInkBlue: string;
  formInkGreen: string;
  formInkRed: string;
  formStampCheck: string;
  formStampCross: string;
  formStampDot: string;
  formStampDate: string;
  formStampInitials: string;
  formStampFreeText: string;
  formDefaultOptApproved: string;
  formDefaultOptPending: string;
  formDefaultOptRejected: string;
  formToastSetupProfile: string;
  formToastNoMatch: string;
  formToastAutoFilledOne: string;
  formToastAutoFilledMany: string;
  formStampGroupAria: string;
  formStampCheckTitle: string;
  formStampCrossTitle: string;
  formStampDotTitle: string;
  formStampInitialsTitle: string;
  formInkColorTitle: string;
  formToastProfileFilledOne: string;
  formToastProfileFilledMany: string;
  formToastProfileSavedNoMatch: string;
  formToastProfileSaved: string;
  formToastJsonEmpty: string;
  formToastJsonExported: string;
  formToastJsonNoMatch: string;
  formToastJsonRestoredOne: string;
  formToastJsonRestoredMany: string;
  formToastJsonInvalid: string;
  formToastCsvTemplateEmpty: string;
  formToastCsvTemplateDownloaded: string;
  formToastCsvEmpty: string;
  formToastCsvLoaded: string;
  formToastCsvParseFailed: string;
  formBatchGenerating: string;
  formToastBatchDone: string;
  formToastBatchFailed: string;
  formCloseInspector: string;
  formAddAcroFieldsHeading: string;
  formDefaultFontHelvetica: string;
  formSelectedFieldHeading: string;
  formDeleteFieldTitle: string;
  formFieldNameLabel: string;
  formDropdownOptionsLabel: string;
  formDropdownOptionsPlaceholder: string;
  formNoFieldSelectedHint: string;
  formProfileFullName: string;
  formProfileInitials: string;
  formProfileFirstName: string;
  formProfileLastName: string;
  formProfileEmail: string;
  formProfilePhone: string;
  formProfileCompany: string;
  formProfileJobTitle: string;
  formProfileAddress: string;
  formProfileCity: string;
  formProfilePostalCode: string;
  formProfileCountry: string;
  formProfileTaxId: string;
  formPhFullName: string;
  formPhInitials: string;
  formPhFirstName: string;
  formPhLastName: string;
  formPhEmail: string;
  formPhCompany: string;
  formPhJobTitle: string;
  formPhAddress: string;
  formPhCity: string;
  formPhPostalCode: string;
  formPhCountry: string;
  formPhTaxId: string;
  formDateFmtLabel: string;
  formDateFmtIso: string;
  formDateFmtUs: string;
  formDateFmtEu: string;
  formSaveAndFillBtn: string;
  formSaveProfileBtn: string;
  formJsonSnapshotHeading: string;
  formJsonSnapshotHint: string;
  formExportJsonBtn: string;
  formImportJsonBtn: string;
  formCsvMergeHeading: string;
  formCsvMergeHint: string;
  formDownloadCsvTemplateBtn: string;
  formUploadCsvBtn: string;
  formCsvMetaOneRow: string;
  formCsvMetaManyRows: string;
  formCsvFilenameColLabel: string;
  formCsvFilenameRowNum: string;
  formCsvFlattenPdfs: string;
  formCsvGenerateBtn: string;
  formPlaceBanner: string;
  formDragHandleTitle: string;
  formStampCheckAria: string;
  formStampCrossAria: string;
  formStampDotAria: string;
  formStampDatePlaceholder: string;
  formStampInitialsPlaceholder: string;
  formStampTextPlaceholder: string;
  formResizeHandleTitle: string;
}

export const m2En: M2Dictionary = {
  // WorkspaceErrorBoundary (err*)
  errUnexpected: 'Unexpected error',
  errBoundaryHeading: '{area} encountered an error',
  errBoundaryBody:
    'Your PDF document and local data are safe. Recover this view or return to Page Overview without restarting the app.',
  errTechnicalDetails: 'Technical details',
  errRecoverRetry: 'Recover & Retry',
  errReturnOverview: 'Return to Overview',
  errLoadingStudio: 'Loading Studio…',

  // RedactionOverlay (redact*)
  redactSearchPlaceholder: 'Search text across all pages…',
  redactMarkAll: 'Mark All',
  redactAutoFindPii: 'Auto-Find PII:',
  redactPiiEmails: 'Emails',
  redactPiiPhones: 'Phones',
  redactPiiAmounts: '$ Amounts',
  redactBlackout: 'Blackout',
  redactWhiteout: 'Whiteout',
  redactStampPlaceholder: 'Stamp (e.g. REDACTED)',
  redactStampTitle: 'Optional exemption text burned onto redacted box',
  redactDragHint: 'Drag on page to mark area for permanent destruction',
  redactMarkSingular: '{count} mark',
  redactMarkPlural: '{count} marks',
  redactClear: 'Clear',
  redactBurnTitle: 'Permanently destroy underlying text tokens & image pixels across marked zones',
  redactBurnBtn: 'Burn Redactions ({count})',
  redactZoneMarkedTitle: 'Marked for irreversible pixel & stream destruction',
  redactRemoveMarkTitle: 'Remove redaction mark',

  // SignatureCreatorModal (sigModal*)
  sigModalInkMidnight: 'Midnight Ink',
  sigModalInkRoyalBlue: 'Royal Blue',
  sigModalInkCrimson: 'Crimson Ink',
  sigModalDefaultName: 'My Signature',
  sigModalSavedDefaultName: 'Saved Signature',
  sigModalErrNoInk: 'No dark signature ink detected in image. Try a higher-contrast photo.',
  sigModalErrReadImage: 'Could not read uploaded image.',
  sigModalErrDrawFirst: 'Please draw your signature on the pad first.',
  sigModalErrEnterName: 'Please enter your name or initials.',
  sigModalErrChooseImage: 'Please choose a signature image first.',
  sigModalErrGenerate: 'Unable to generate signature image.',
  sigModalTitle: 'Create & Save Local Signature',
  sigModalCloseTitle: 'Close',
  sigModalTabDraw: 'Draw',
  sigModalTabType: 'Type',
  sigModalTabUpload: 'Upload Scan',
  sigModalLabelField: 'Label',
  sigModalLabelPlaceholder: 'e.g. Full Signature, Initials',
  sigModalInkColor: 'Ink Color',
  sigModalClearPad: 'Clear',
  sigModalTypePlaceholder: 'Type your full name or initials…',
  sigModalFontCursive: 'Handwritten Script',
  sigModalFontSerif: 'Executive Serif',
  sigModalFontMono: 'Initials Mono',
  sigModalTypePreview: 'Signature Preview',
  sigModalUploadHint: 'Select a photo or scan of wet-ink signature (background removed locally)',
  sigModalUploadPreviewAlt: 'Extracted signature preview',
  sigModalPrivacyNote: 'Saved 100% locally on this device (never uploaded).',
  sigModalCancel: 'Cancel',
  sigModalSaveBtn: 'Save to Local Vault',

  // SignatureVaultPanel (sigVault*)
  sigVaultTitle: 'Encrypted Signature Vault',
  sigVaultClosePanelTitle: 'Close panel',
  sigVaultEncryptedAtRest: '{cipher} Encrypted at Rest',
  sigVaultLockNowTitle: 'Lock signatures & X.509 private keys immediately',
  sigVaultLockBtn: 'Lock',
  sigVaultSubDeviceKey: 'Sealed with Non-Extractable Device Key · zero plaintext on disk',
  sigVaultSubPassphraseUnlocked: 'Protected by Master Passphrase (PBKDF2-SHA256 210K)',
  sigVaultSubPassphraseLocked: 'Locked · enter Master Passphrase to decrypt signatures & keys',
  sigVaultSetPassphraseBtn: 'Set Master Passphrase',
  sigVaultSwitchDeviceKeyBtn: 'Switch to Device Key',
  sigVaultNewPassphrasePlaceholder: 'New Master Passphrase (min 6 chars)',
  sigVaultConfirmPassphrasePlaceholder: 'Confirm Master Passphrase',
  sigVaultReencrypting: 'Re-encrypting…',
  sigVaultEncryptWithPassphraseBtn: 'Encrypt Vaults with Passphrase',
  sigVaultCurrentPassphrasePlaceholder: 'Current Master Passphrase',
  sigVaultUpdating: 'Updating…',
  sigVaultConfirmDeviceKeyBtn: 'Confirm Switch to Device Key',
  sigVaultLockedTitle: 'Vault is Encrypted & Locked',
  sigVaultLockedDesc:
    'Enter your Master Passphrase to decrypt visual signatures, government .p12/.pfx identities, and X.509 private keys in memory.',
  sigVaultUnlockPlaceholder: 'Enter Master Vault Passphrase…',
  sigVaultDecrypting: 'Decrypting…',
  sigVaultUnlockBtn: 'Unlock Vault',
  sigVaultSubtitle:
    'Click any saved signature to stamp onto Page {page}, or use cryptographic Government / eIDAS QES signing.',
  sigVaultNewSigBtn: 'New Visual Signature',
  sigVaultGovSignTitle:
    'Sign with Government .p12/.pfx, eIDAS PAdES-B, Turkish e-İmza / German QES / US PIV Smart Card',
  sigVaultGovSignBtn: 'Gov / eIDAS / X.509 e-Sign…',
  sigVaultAntiCopyTitle: 'Anti-Copy Signature Shield',
  sigVaultPresetNotary: 'Notary',
  sigVaultPresetGuilloche: 'Guilloché',
  sigVaultPresetForensic: 'Forensic',
  sigVaultPurposePlaceholder: 'Purpose lock (e.g. LEASE ONLY · NOT FOR REUSE)',
  sigVaultFuseRasterLabel: 'Fuse with page pixels on Flatten (blocks PNG extraction)',
  sigVaultInspectTitle:
    'Upload any cropped signature PNG to check if it contains a hidden pullMyDesk document-binding forensic watermark',
  sigVaultInspectBtn: 'Inspect Suspect Signature PNG…',
  sigVaultForensicVerified: '✓ Hidden Forensic Watermark Verified',
  sigVaultForensicCrcMismatch: '⚠ Forensic Tag Found (CRC Mismatch)',
  sigVaultForensicUnknownDoc: 'Unknown',
  sigVaultForensicDoc: 'Doc: {doc}',
  sigVaultForensicHashDate: 'Hash: #{hash} · Date: {date}',
  sigVaultForensicPurpose: 'Purpose: {purpose}',
  sigVaultForensicNone: 'No pullMyDesk invisible forensic watermark detected in that image.',
  sigVaultPlacedOne: '{count} signature placed on document',
  sigVaultPlacedMany: '{count} signatures placed on document',
  sigVaultFlattenAllBtn: 'Flatten All',
  sigVaultEmptyTitle: 'No saved signatures yet.',
  sigVaultEmptyDesc: 'Create one above — saved AES-256-GCM encrypted on this device.',
  sigVaultPlaceTitle: 'Place "{name}" onto Page {page}',
  sigVaultClickToPlace: 'Click to place on Page {page}',
  sigVaultDeleteTitle: 'Remove from encrypted vault',
  sigVaultSyncTitle: 'Encrypted Device Sync',
  sigVaultBackupTitle: 'Export AES-256-GCM encrypted .pdfvault file',
  sigVaultBackupBtn: 'Backup',
  sigVaultRestoreTitle: 'Restore signatures from encrypted .pdfvault file',
  sigVaultRestoreBtn: 'Restore',
  sigVaultSyncPassphrasePlaceholder: 'Backup file passphrase (min 4 chars)',
  sigVaultEncryptSaveBtn: 'Encrypt & Save .pdfvault',
  sigVaultChooseDecryptBtn: 'Choose .pdfvault & Decrypt',
  sigVaultSyncExported: 'Exported AES-256-GCM .pdfvault!',
  sigVaultSyncImportedOne: 'Imported {count} encrypted signature!',
  sigVaultSyncImportedMany: 'Imported {count} encrypted signatures!',
  sigVaultMsgEnabledPassphrase: 'Re-encrypted signatures & keys with PBKDF2-SHA256 (210K) + AES-256-GCM.',
  sigVaultMsgSwitchedDeviceKey: 'Switched to automatic Non-Extractable Device Key AES-256-GCM.',
  sigVaultErrPassphraseMin4: 'Please choose a passphrase of at least 4 characters.',
  sigVaultErrPassphraseMin6: 'Use at least 6 characters for your Master Vault Passphrase.',
  sigVaultErrPassphraseMismatch: 'Passphrases do not match.',
  sigVaultErrExportFailed: 'Vault export failed.',
  sigVaultErrInvalidFormat: 'Invalid .pdfvault file format.',
  sigVaultErrBadHeader: 'Unrecognized vault backup header.',
  sigVaultErrMalformedPayload: 'Malformed vault payload.',
  sigVaultErrDecryptFailed: 'Decryption failed — incorrect passphrase or corrupted backup file.',
  sigVaultErrIncorrectPassphrase: 'Incorrect passphrase.',
  sigVaultErrEnableLock: 'Could not enable passphrase lock.',
  sigVaultErrIncorrectCurrentPassphrase: 'Incorrect current passphrase.',

  // MeasurementOverlay (measure*)
  measureToolCalibrate: 'Calibrate',
  measureToolCalibrateTitle:
    'Click 2 points on a known wall or scale bar to calibrate real-world scale',
  measureToolLength: 'Length',
  measureToolLengthTitle: '2-Point Calibrated Length Ruler (Hold Shift for 0°/45°/90° Ortho Snap)',
  measureToolArea: 'Area',
  measureToolAreaTitle: 'Polygonal Room Area & Perimeter (Double-click or press Enter to close)',
  measureToolPath: 'Path',
  measureToolPathTitle: 'Multi-Segment Path / Wall / Conduit Perimeter Length',
  measureToolAngle: 'Angle',
  measureToolAngleTitle: '3-Point Angle Protractor (Arm A → Vertex → Arm B)',
  measureToolCount: 'Count',
  measureToolCountTitle: 'Click items on plans to drop numbered Count Tally Pins (1, 2, 3…)',
  measureScalePresetTitle: 'Drawing Scale Preset (or use 2-Point Calibrate)',
  measureScaleCustomLabel: 'Calibrated ({value})',
  measureScaleGroupMetric: 'Metric Scales',
  measureScaleGroupImperial: 'Imperial Architectural',
  measureScalePreset1to100: '1:100 (Metric Floorplan)',
  measureScalePreset1to50: '1:50 (Interior / Room Detail)',
  measureScalePreset1to200: '1:200 (Site Plan)',
  measureScalePreset1to500: '1:500 (Master Site)',
  measureScalePreset1to20: '1:20 (Millwork / Elevation)',
  measureScalePreset1to1Mm: '1:1 (True Paper mm)',
  measureScalePresetQuarterIn: '1/4" = 1\'-0" (1:48 Arch)',
  measureScalePresetEighthIn: '1/8" = 1\'-0" (1:96 Arch)',
  measureScalePresetHalfIn: '1/2" = 1\'-0" (1:24 Arch)',
  measureScalePresetOneIn10Ft: '1" = 10\'-0" (Civil)',
  measureScalePreset1to1In: '1:1 (True Paper in)',
  measureUnitSelectTitle: 'Display Measurement Units',
  measureAllPagesBtn: 'All Pgs',
  measureAllPagesTitle: "Apply this page's scale & unit to every page in the PDF",
  measureCountCatSelectTitle: 'Active Count Tally Category',
  measureCatOutlets: 'Outlets',
  measureCatLights: 'Lights',
  measureCatDoors: 'Doors',
  measureCatWindows: 'Windows',
  measureCatSprinklers: 'Fire / HVAC',
  measureCatFixtures: 'Fixtures',
  measureNewCatPlaceholder: 'Category…',
  measureNewCatBtn: 'New',
  measureNewCatTitle: 'Create new Count Tally Category',
  measureMarkupColorTitle: 'Markup color {hex}',
  measureTakeoffBtn: 'Takeoff ({count})',
  measureTakeoffBtnTitle: 'Open Quantity Takeoff & Count Tally Panel',
  measureExportCsvTitle: 'Export Quantity Takeoff & Counts as .CSV',
  measureExportXlsxTitle: 'Export 2-Sheet Quantity Takeoff Workbook (.XLSX)',
  measureClearPageTitle: 'Clear measurements on current page',
  measureBurnPdfBtn: 'Burn to PDF',
  measureBurnPdfTitle: 'Permanently burn vector dimensions, areas & count pins into the PDF',
  measureHudRefSpan: 'Ref span: {value} {unit} ({pts} pt)',
  measureHudPathPreview: 'Path: {value} (dbl-click to finish)',
  measurePinTitle: '{category} #{num} (Click to select, Del to remove)',
  measureOrthoBadge: 'ORTHO',
  measureFinishArea: 'Finish Area (Enter)',
  measureFinishPath: 'Finish Path (Enter)',
  measureCancel: 'Cancel',
  measureCalPopoverTitle: 'Set Real-World Distance',
  measureCalApplyPage: 'Apply to Page',
  measureCalAllPages: 'All Pages',
  measureClose: 'Close',
  measureDefaultRoomLabel: 'Room {num}',
  measureDefaultPathLabel: 'Path {num}',
  measureDefaultDimLabel: 'Dim {num}',
  measureDefaultAngleLabel: 'Angle {num}',
  measureTakeoffHeading: 'Quantity Takeoff ({count})',
  measureCountTalliesHeading: 'COUNT TALLIES ({count} TOTAL)',
  measureActivateCatTitle: 'Click to activate this count category',
  measureGeometryTotalsHeading: 'GEOMETRY TOTALS',
  measureTotalAreaLabel: 'Total Area',
  measureTotalLinearLabel: 'Total Linear',
  measureTakeoffEmpty:
    'Select Length, Area, Path, Angle, or Count in the toolbar and click on your blueprint to start measuring.',
  measurePageShort: 'P.{page}',
  measureDeleteItemTitle: 'Delete measurement',
  measureTakeoffExportCsv: 'Export .CSV',
  measureTakeoffExportXlsx: 'Export .XLSX',
  measureToastExportCsv: 'Exported quantity takeoff "{file}"',
  measureToastExportXlsx: 'Exported 2-sheet Excel takeoff "{file}"',

  // QrStudioModal (qr*)
  qrTitle: 'Vector QR Code Generator & PDF Stamper',
  qrSubtitle:
    '100% local ISO/IEC 18004 Reed-Solomon QR encoder — stamp crisp vector modules onto PDFs or export SVG/PNG',
  qrClose: 'Close',
  qrDefaultCaption: 'SCAN TO VERIFY',
  qrTabUrl: 'URL / Link',
  qrTabDocId: 'Doc Verification ID',
  qrTabWifi: 'Wi-Fi Access',
  qrTabVcard: 'vCard Contact',
  qrTabText: 'Plain Text',
  qrFieldTargetUrl: 'Target URL',
  qrFieldDocRef: 'Document Reference / Hash String',
  qrFieldPlainText: 'QR Text Content',
  qrPayloadPlaceholder: 'Enter URL or verification payload…',
  qrWifiSsidLabel: 'Wi-Fi Network Name (SSID)',
  qrWifiSecurityLabel: 'Security',
  qrWifiSecurityOpen: 'Open (No Password)',
  qrWifiPasswordLabel: 'Wi-Fi Password',
  qrVcardFullName: 'Full Name',
  qrVcardOrg: 'Company / Org',
  qrVcardPhone: 'Phone',
  qrVcardEmail: 'Email',
  qrStampPositionLabel: 'Stamp Position',
  qrPosBottomRight: 'Bottom Right',
  qrPosBottomLeft: 'Bottom Left',
  qrPosTopRight: 'Top Right',
  qrPosTopLeft: 'Top Left',
  qrPosCenter: 'Page Center',
  qrTargetPagesLabel: 'Target Pages',
  qrScopeCurrentPage: 'Current Page (Page {page})',
  qrScopeFirstPage: 'First Page Only (Cover)',
  qrScopeLastPage: 'Last Page Only (Sign-off)',
  qrScopeSelectedPages: 'Selected Pages ({count})',
  qrScopeAllPages: 'All Pages ({count})',
  qrPhysicalSizeLabel: 'Physical Size ({size} mm)',
  qrPageMarginLabel: 'Page Margin ({margin} mm)',
  qrEccLabel: 'Error Correction',
  qrEccLow: 'Low (7% recovery)',
  qrEccMedium: 'Medium (15% — Standard)',
  qrEccQuartile: 'Quartile (25% — Print)',
  qrEccHigh: 'High (30% — Max Resilience)',
  qrModuleColorLabel: 'QR Module Color',
  qrCaptionLabel: 'Optional Label Below QR',
  qrCaptionPlaceholder: 'e.g. SCAN TO VERIFY (leave empty for none)',
  qrWhiteBackdropLabel: 'Include Crisp White Quiet-Zone Card',
  qrPreviewHeading: 'Live Scannable Vector Preview',
  qrPreviewMeta: 'ISO Version {version} ({size}×{size} modules, ECC-{ecc})',
  qrPreviewEmpty: 'Adjust payload to preview QR code',
  qrPreviewTip:
    'Point your phone camera at this preview to test scanning. Stamp Vector QR writes true PDF vector rectangles; Place Draggable lets you drag & resize freely on the page.',
  qrPayloadLength: 'Payload length: {bytes} UTF-8 bytes',
  qrDraggableLabel: 'QR ({type})',
  qrPlaceDraggableBtn: 'Place Draggable on Page',
  qrPlaceDraggableTitle: 'Drop onto current page as a freely draggable & resizable element',
  qrStampBtn: 'Stamp Vector QR onto PDF',
  qrStampingBtn: 'Stamping…',
  qrErrPayloadTooLong:
    'QR payload is too long (over ~500 bytes). Shorten the text or switch Error Correction to L.',
  qrErrStampFailed: 'QR stamping failed.',
  qrStampedSummaryOne: 'Stamped vector QR (v{version}) on {count} page',
  qrStampedSummaryMany: 'Stamped vector QR (v{version}) on {count} pages',
  qrStampedSuccess: '{summary} — infinitely sharp at any zoom!',
  qrToastExportSvg: 'Exported crisp vector QR (.SVG)',
  qrToastExportPng: 'Exported high-resolution QR (.PNG)',

  // DirectEditOverlay (directEdit*)
  directEditErrInvalidImage: 'Invalid image',
  directEditDefaultTextBlock: 'New Editable Text Block',
  directEditUndoRedoGroup: 'Direct Edit Undo and Redo',
  directEditUndo: 'Undo Direct Edit (Ctrl+Z)',
  directEditUndoWithSteps: 'Undo Direct Edit (Ctrl+Z) — {count} step(s)',
  directEditRedo: 'Redo Direct Edit (Ctrl+Y / Ctrl+Shift+Z)',
  directEditInspecting: 'Inspecting…',
  directEditPendingOne: '{count} edit',
  directEditPendingMany: '{count} edits',
  directEditCloseInspector: 'Close Inspector',
  directEditFontSans: 'Sans (Helvetica)',
  directEditFontSerif: 'Serif (Times)',
  directEditFontMono: 'Mono (Courier)',
  directEditSizePt: 'Size (pt)',
  directEditColor: 'Color',
  directEditBold: 'Bold',
  directEditItalic: 'Italic',
  directEditAlignTextLeft: 'Align Left',
  directEditAlignTextCenter: 'Align Center',
  directEditAlignTextRight: 'Align Right',
  directEditImageHeading: 'Image',
  directEditReplaceImage: 'Replace Image',
  directEditShapeFill: 'Fill',
  directEditShapeBorder: 'Border',
  directEditAlignLeftEdges: 'Align Left Edges',
  directEditAlignPageLeft: 'Align to Page Left',
  directEditAlignCenterH: 'Align Horizontal Centers',
  directEditCenterHorizontally: 'Center Horizontally',
  directEditAlignRightEdges: 'Align Right Edges',
  directEditAlignPageRight: 'Align to Page Right',
  directEditAlignTopEdges: 'Align Top Edges',
  directEditAlignPageTop: 'Align to Page Top',
  directEditAlignCenterV: 'Align Vertical Centers',
  directEditCenterVertically: 'Center Vertically',
  directEditAlignBottomEdges: 'Align Bottom Edges',
  directEditAlignPageBottom: 'Align to Page Bottom',
  directEditMatchWidth: 'Match Width',
  directEditMatchHeight: 'Match Height',
  directEditDistributeH: 'Distribute Horizontally',
  directEditDistributeV: 'Distribute Vertically',
  directEditOpacity: 'Opacity',
  directEditRotate90: 'Rotate 90°',
  directEditBringToFront: 'Bring to front',
  directEditSendToBack: 'Send to back',
  directEditDuplicate: 'Duplicate (Ctrl+D)',
  directEditDelete: 'Delete (Del)',
  directEditVectorAlt: 'Vector element',
  directEditQuickEditText: 'Edit Text',
  directEditResizeImageTitle: 'Drag to resize (hold Shift for free aspect)',
  directEditResizeBoxTitle: 'Drag to resize bounding box / reflow width',

  // FormBuilderOverlay (form*)
  formInkBlack: 'Jet Black',
  formInkBlue: 'Pen Blue',
  formInkGreen: 'Approval Green',
  formInkRed: 'Crimson Red',
  formStampCheck: 'Checkmark (✓)',
  formStampCross: 'Cross (✕)',
  formStampDot: 'Radio Dot (●)',
  formStampDate: "Today's Date",
  formStampInitials: 'Initials',
  formStampFreeText: 'Free Text',
  formDefaultOptApproved: 'Approved',
  formDefaultOptPending: 'Pending Review',
  formDefaultOptRejected: 'Rejected',
  formToastSetupProfile:
    'Set up your local Autofill Profile in the Inspector — saved 100% privately on this device!',
  formToastNoMatch:
    'No matching AcroForm field names found on this PDF — drop Free Text / Date / Initials stamps or rename fields!',
  formToastAutoFilledOne: 'Auto-filled {count} form field from your local profile!',
  formToastAutoFilledMany: 'Auto-filled {count} form fields from your local profile!',
  formStampGroupAria: 'Quick Fill & Sign Stamps',
  formStampCheckTitle: 'Quick Checkmark Stamp (✓) — click anywhere on page to place',
  formStampCrossTitle: 'Quick Cross Stamp (✕) — click anywhere on page to place',
  formStampDotTitle: 'Quick Radio Dot Stamp (●) — click anywhere on page to place',
  formStampInitialsTitle: 'Initials ({initials})',
  formInkColorTitle: 'Quick Fill & Sign Ink Color',
  formToastProfileFilledOne: 'Auto-filled {count} form field!',
  formToastProfileFilledMany: 'Auto-filled {count} form fields!',
  formToastProfileSavedNoMatch:
    'Saved Autofill Profile locally (no matching AcroForm field names on this PDF).',
  formToastProfileSaved: 'Saved Autofill Profile locally on this device.',
  formToastJsonEmpty: 'No active form fields or named text stamps to export.',
  formToastJsonExported: 'Exported {count} field value(s) to "{file}"',
  formToastJsonNoMatch: 'Imported JSON had {count} key(s), but none matched field names in this PDF.',
  formToastJsonRestoredOne: 'Restored {count} form field from "{file}"!',
  formToastJsonRestoredMany: 'Restored {count} form fields from "{file}"!',
  formToastJsonInvalid: 'Invalid JSON file. Expected key-value pairs or a pullMyDesk form export.',
  formToastCsvTemplateEmpty:
    'Add at least one Text Field or Free Text box first so CSV headers can be generated.',
  formToastCsvTemplateDownloaded: 'Downloaded CSV batch template "{file}"',
  formToastCsvEmpty: 'CSV file must have a header row and at least 1 data row.',
  formToastCsvLoaded: 'Loaded "{file}" ({rows} rows, {cols} columns)',
  formToastCsvParseFailed: 'Failed to parse CSV file.',
  formBatchGenerating: 'Generating {done} / {total} PDFs…',
  formToastBatchDone: 'Batch-filled {count} personalized PDFs into "{file}"!',
  formToastBatchFailed: 'Batch CSV form fill failed.',
  formCloseInspector: 'Close Inspector',
  formAddAcroFieldsHeading: 'Add AcroForm Fields',
  formDefaultFontHelvetica: 'Helvetica (Standard WinAnsi)',
  formSelectedFieldHeading: 'Selected Field',
  formDeleteFieldTitle: 'Delete selected field or stamp',
  formFieldNameLabel: 'Field Name / CSV Column',
  formDropdownOptionsLabel: 'Dropdown Options (comma-separated)',
  formDropdownOptionsPlaceholder: 'Option A, Option B',
  formNoFieldSelectedHint:
    'Click any form box or stamp on the page to edit its CSV mapping name or options.',
  formProfileFullName: 'Full Name',
  formProfileInitials: 'Initials',
  formProfileFirstName: 'First Name',
  formProfileLastName: 'Last Name',
  formProfileEmail: 'Email',
  formProfilePhone: 'Phone',
  formProfileCompany: 'Company / Org',
  formProfileJobTitle: 'Job Title',
  formProfileAddress: 'Street Address',
  formProfileCity: 'City',
  formProfilePostalCode: 'Postal / ZIP',
  formProfileCountry: 'Country',
  formProfileTaxId: 'Tax ID / VAT',
  formPhFullName: 'Ada Lovelace',
  formPhInitials: 'AL',
  formPhFirstName: 'Ada',
  formPhLastName: 'Lovelace',
  formPhEmail: 'ada@example.com',
  formPhCompany: 'Analytical Engines Ltd',
  formPhJobTitle: 'Chief Engineer',
  formPhAddress: '12 St James Square',
  formPhCity: 'London',
  formPhPostalCode: 'SW1Y 4LB',
  formPhCountry: 'United Kingdom',
  formPhTaxId: 'Optional',
  formDateFmtLabel: 'Date Stamp Format',
  formDateFmtIso: 'ISO ({sample})',
  formDateFmtUs: 'US ({sample})',
  formDateFmtEu: 'EU ({sample})',
  formSaveAndFillBtn: 'Save & Auto-Fill Now',
  formSaveProfileBtn: 'Save Profile Locally',
  formJsonSnapshotHeading: 'Form JSON Snapshot',
  formJsonSnapshotHint: 'Save filled answers as reusable .json or load saved values into this form.',
  formExportJsonBtn: 'Export Form .JSON',
  formImportJsonBtn: 'Import .JSON Data…',
  formCsvMergeHeading: 'CSV Mail-Merge (.ZIP)',
  formCsvMergeHint:
    'Generate 1 personalized PDF per CSV row using AcroForms or placed {freeText} / {addField} boxes.',
  formDownloadCsvTemplateBtn: 'Download CSV Template',
  formUploadCsvBtn: 'Upload Filled .CSV…',
  formCsvMetaOneRow: '{rows} row · {matched}/{total} cols matched',
  formCsvMetaManyRows: '{rows} rows · {matched}/{total} cols matched',
  formCsvFilenameColLabel: 'Filename Column',
  formCsvFilenameRowNum: 'Row Number (001, 002…)',
  formCsvFlattenPdfs: 'Flatten PDFs',
  formCsvGenerateBtn: 'Generate {count} PDFs (.ZIP)',
  formPlaceBanner: 'Click anywhere on Page {page} to place {stamp} (Esc to stop)',
  formDragHandleTitle: '{name} — Drag to reposition',
  formStampCheckAria: 'Checkmark stamp',
  formStampCrossAria: 'Cross stamp',
  formStampDotAria: 'Radio dot stamp',
  formStampDatePlaceholder: 'YYYY-MM-DD',
  formStampInitialsPlaceholder: 'AB',
  formStampTextPlaceholder: 'Type text…',
  formResizeHandleTitle: 'Resize field or stamp',
};

export const m2Tr: M2Dictionary = {
  // WorkspaceErrorBoundary (err*)
  errUnexpected: 'Beklenmeyen hata',
  errBoundaryHeading: '{area} bir hatayla karşılaştı',
  errBoundaryBody:
    'PDF belgeniz ve yerel verileriniz güvende. Uygulamayı yeniden başlatmadan bu görünümü kurtarın veya Sayfa Genel Bakışı’na dönün.',
  errTechnicalDetails: 'Teknik ayrıntılar',
  errRecoverRetry: 'Kurtar ve Yeniden Dene',
  errReturnOverview: 'Genel Bakışa Dön',
  errLoadingStudio: 'Stüdyo yükleniyor…',

  // RedactionOverlay (redact*)
  redactSearchPlaceholder: 'Tüm sayfalarda metin ara…',
  redactMarkAll: 'Tümünü İşaretle',
  redactAutoFindPii: 'Otomatik PII Bul:',
  redactPiiEmails: 'E-postalar',
  redactPiiPhones: 'Telefonlar',
  redactPiiAmounts: '₺ Tutarlar',
  redactBlackout: 'Siyah Karartma',
  redactWhiteout: 'Beyaz Örtme',
  redactStampPlaceholder: 'Damga (örn. KARARTILDI)',
  redactStampTitle: 'Karartılan kutunun üzerine kalıcı yazılacak isteğe bağlı açıklama',
  redactDragHint: 'Kalıcı olarak silinecek alanı işaretlemek için sayfada sürükleyin',
  redactMarkSingular: '{count} işaret',
  redactMarkPlural: '{count} işaret',
  redactClear: 'Temizle',
  redactBurnTitle: 'İşaretli alanlardaki metin öğelerini ve görsel piksellerini kalıcı olarak yok edin',
  redactBurnBtn: 'Karartmaları Uygula ({count})',
  redactZoneMarkedTitle: 'Geri döndürülemez piksel ve veri akışı silme için işaretlendi',
  redactRemoveMarkTitle: 'Karartma işaretini kaldır',

  // SignatureCreatorModal (sigModal*)
  sigModalInkMidnight: 'Gece Mürekkebi',
  sigModalInkRoyalBlue: 'Kraliyet Mavisi',
  sigModalInkCrimson: 'Koyu Kırmızı Mürekkep',
  sigModalDefaultName: 'İmzam',
  sigModalSavedDefaultName: 'Kayıtlı İmza',
  sigModalErrNoInk:
    'Görselde koyu imza mürekkebi algılanmadı. Daha yüksek kontrastlı bir fotoğraf deneyin.',
  sigModalErrReadImage: 'Yüklenen görsel okunamadı.',
  sigModalErrDrawFirst: 'Lütfen önce çizim alanına imzanızı çizin.',
  sigModalErrEnterName: 'Lütfen adınızı veya baş harflerinizi girin.',
  sigModalErrChooseImage: 'Lütfen önce bir imza görseli seçin.',
  sigModalErrGenerate: 'İmza görseli oluşturulamadı.',
  sigModalTitle: 'Yerel İmza Oluştur ve Kaydet',
  sigModalCloseTitle: 'Kapat',
  sigModalTabDraw: 'Çiz',
  sigModalTabType: 'Yaz',
  sigModalTabUpload: 'Tarama Yükle',
  sigModalLabelField: 'Etiket',
  sigModalLabelPlaceholder: 'örn. Tam İmza, Paraf',
  sigModalInkColor: 'Mürekkep Rengi',
  sigModalClearPad: 'Temizle',
  sigModalTypePlaceholder: 'Tam adınızı veya baş harflerinizi yazın…',
  sigModalFontCursive: 'El Yazısı',
  sigModalFontSerif: 'Klasik Serif',
  sigModalFontMono: 'Paraf Mono',
  sigModalTypePreview: 'İmza Önizlemesi',
  sigModalUploadHint: 'Islak imzalı fotoğraf veya tarama seçin (arka plan cihazda temizlenir)',
  sigModalUploadPreviewAlt: 'Çıkarılan imza önizlemesi',
  sigModalPrivacyNote: 'Bu cihazda %100 yerel olarak kaydedilir (asla yüklenmez).',
  sigModalCancel: 'İptal',
  sigModalSaveBtn: 'Yerel Kasaya Kaydet',

  // SignatureVaultPanel (sigVault*)
  sigVaultTitle: 'Şifreli İmza Kasası',
  sigVaultClosePanelTitle: 'Paneli kapat',
  sigVaultEncryptedAtRest: 'Beklemede {cipher} Şifreli',
  sigVaultLockNowTitle: 'İmzaları ve X.509 özel anahtarlarını hemen kilitle',
  sigVaultLockBtn: 'Kilitle',
  sigVaultSubDeviceKey: 'Çıkarılamaz Cihaz Anahtarı ile mühürlü · diskte sıfır düz metin',
  sigVaultSubPassphraseUnlocked: 'Ana Parola ile korunuyor (PBKDF2-SHA256 210K)',
  sigVaultSubPassphraseLocked: 'Kilitli · imzaların ve anahtarların şifresini çözmek için Ana Parolayı girin',
  sigVaultSetPassphraseBtn: 'Ana Parola Belirle',
  sigVaultSwitchDeviceKeyBtn: 'Cihaz Anahtarına Geç',
  sigVaultNewPassphrasePlaceholder: 'Yeni Ana Parola (en az 6 karakter)',
  sigVaultConfirmPassphrasePlaceholder: 'Ana Parolayı Onayla',
  sigVaultReencrypting: 'Yeniden şifreleniyor…',
  sigVaultEncryptWithPassphraseBtn: 'Kasaları Parolayla Şifrele',
  sigVaultCurrentPassphrasePlaceholder: 'Geçerli Ana Parola',
  sigVaultUpdating: 'Güncelleniyor…',
  sigVaultConfirmDeviceKeyBtn: 'Cihaz Anahtarına Geçişi Onayla',
  sigVaultLockedTitle: 'Kasa Şifreli ve Kilitli',
  sigVaultLockedDesc:
    'Görsel imzaların, resmî .p12/.pfx kimliklerinin ve X.509 özel anahtarlarının bellekte şifresini çözmek için Ana Parolanızı girin.',
  sigVaultUnlockPlaceholder: 'Ana Kasa Parolasını girin…',
  sigVaultDecrypting: 'Şifre çözülüyor…',
  sigVaultUnlockBtn: 'Kasanın Kilidini Aç',
  sigVaultSubtitle:
    'Sayfa {page} üzerine damgalamak için kayıtlı bir imzaya tıklayın veya kriptografik Resmî / eIDAS QES imzalamayı kullanın.',
  sigVaultNewSigBtn: 'Yeni Görsel İmza',
  sigVaultGovSignTitle:
    'Resmî .p12/.pfx, eIDAS PAdES-B, Türk e-İmza / Alman QES / ABD PIV Akıllı Kartı ile imzalayın',
  sigVaultGovSignBtn: 'Resmî / eIDAS / X.509 e-İmza…',
  sigVaultAntiCopyTitle: 'Kopyalama Karşıtı İmza Kalkanı',
  sigVaultPresetNotary: 'Noter',
  sigVaultPresetGuilloche: 'Giyöş',
  sigVaultPresetForensic: 'Adli',
  sigVaultPurposePlaceholder: 'Amaç kilidi (örn. YALNIZCA KİRA SÖZLEŞMESİ · TEKRAR KULLANILAMAZ)',
  sigVaultFuseRasterLabel: 'Düzleştirme sırasında sayfa pikselleriyle birleştir (PNG çıkarmayı engeller)',
  sigVaultInspectTitle:
    'Gizli pullMyDesk belge bağlayıcı adli filigran içerip içermediğini kontrol etmek için kırpılmış bir imza PNG dosyası yükleyin',
  sigVaultInspectBtn: 'Şüpheli İmza PNG’sini İncele…',
  sigVaultForensicVerified: '✓ Gizli Adli Filigran Doğrulandı',
  sigVaultForensicCrcMismatch: '⚠ Adli Etiket Bulundu (CRC Uyuşmazlığı)',
  sigVaultForensicUnknownDoc: 'Bilinmiyor',
  sigVaultForensicDoc: 'Belge: {doc}',
  sigVaultForensicHashDate: 'Özet: #{hash} · Tarih: {date}',
  sigVaultForensicPurpose: 'Amaç: {purpose}',
  sigVaultForensicNone: 'Bu görselde görünmez pullMyDesk adli filigranı algılanmadı.',
  sigVaultPlacedOne: 'Belgeye {count} imza yerleştirildi',
  sigVaultPlacedMany: 'Belgeye {count} imza yerleştirildi',
  sigVaultFlattenAllBtn: 'Tümünü Düzleştir',
  sigVaultEmptyTitle: 'Henüz kayıtlı imza yok.',
  sigVaultEmptyDesc: 'Yukarıdan oluşturun — bu cihazda AES-256-GCM ile şifrelenerek saklanır.',
  sigVaultPlaceTitle: '"{name}" imzasını Sayfa {page} üzerine yerleştir',
  sigVaultClickToPlace: 'Sayfa {page} üzerine yerleştirmek için tıklayın',
  sigVaultDeleteTitle: 'Şifreli kasadan kaldır',
  sigVaultSyncTitle: 'Şifreli Cihaz Eşitleme',
  sigVaultBackupTitle: 'AES-256-GCM şifreli .pdfvault dosyasını dışa aktar',
  sigVaultBackupBtn: 'Yedekle',
  sigVaultRestoreTitle: 'Şifreli .pdfvault dosyasından imzaları geri yükle',
  sigVaultRestoreBtn: 'Geri Yükle',
  sigVaultSyncPassphrasePlaceholder: 'Yedek dosyası parolası (en az 4 karakter)',
  sigVaultEncryptSaveBtn: 'Şifrele ve .pdfvault Kaydet',
  sigVaultChooseDecryptBtn: '.pdfvault Seç ve Şifreyi Çöz',
  sigVaultSyncExported: 'AES-256-GCM .pdfvault dışa aktarıldı!',
  sigVaultSyncImportedOne: '{count} şifreli imza içe aktarıldı!',
  sigVaultSyncImportedMany: '{count} şifreli imza içe aktarıldı!',
  sigVaultMsgEnabledPassphrase:
    'İmzalar ve anahtarlar PBKDF2-SHA256 (210K) + AES-256-GCM ile yeniden şifrelendi.',
  sigVaultMsgSwitchedDeviceKey: 'Otomatik Çıkarılamaz Cihaz Anahtarı AES-256-GCM moduna geçildi.',
  sigVaultErrPassphraseMin4: 'Lütfen en az 4 karakterli bir parola seçin.',
  sigVaultErrPassphraseMin6: 'Ana Kasa Parolanız için en az 6 karakter kullanın.',
  sigVaultErrPassphraseMismatch: 'Parolalar eşleşmiyor.',
  sigVaultErrExportFailed: 'Kasa dışa aktarılamadı.',
  sigVaultErrInvalidFormat: 'Geçersiz .pdfvault dosya biçimi.',
  sigVaultErrBadHeader: 'Tanınmayan kasa yedekleme üstbilgisi.',
  sigVaultErrMalformedPayload: 'Hatalı biçimlendirilmiş kasa verisi.',
  sigVaultErrDecryptFailed: 'Şifre çözülemedi — parola hatalı veya yedek dosyası bozuk.',
  sigVaultErrIncorrectPassphrase: 'Hatalı parola.',
  sigVaultErrEnableLock: 'Parola kilidi etkinleştirilemedi.',
  sigVaultErrIncorrectCurrentPassphrase: 'Geçerli parola hatalı.',

  // MeasurementOverlay (measure*)
  measureToolCalibrate: 'Kalibre Et',
  measureToolCalibrateTitle:
    'Gerçek ölçeği kalibre etmek için bilinen bir duvar veya ölçek çubuğunda 2 noktaya tıklayın',
  measureToolLength: 'Uzunluk',
  measureToolLengthTitle:
    '2 Noktalı Kalibreli Uzunluk Cetveli (0°/45°/90° Dik Hizalama için Shift basılı tutun)',
  measureToolArea: 'Alan',
  measureToolAreaTitle:
    'Çokgen Oda Alanı ve Çevresi (Kapatmak için çift tıklayın veya Enter tuşuna basın)',
  measureToolPath: 'Hat',
  measureToolPathTitle: 'Çok Segmentli Hat / Duvar / Tesisat Çevre Uzunluğu',
  measureToolAngle: 'Açı',
  measureToolAngleTitle: '3 Noktalı Açıölçer (Kol A → Köşe → Kol B)',
  measureToolCount: 'Sayım',
  measureToolCountTitle: 'Numaralı Sayım Pimleri (1, 2, 3…) bırakmak için plan üzerindeki öğelere tıklayın',
  measureScalePresetTitle: 'Çizim Ölçeği Ön Ayarı (veya 2 Noktalı Kalibrasyon kullanın)',
  measureScaleCustomLabel: 'Kalibreli ({value})',
  measureScaleGroupMetric: 'Metrik Ölçekler',
  measureScaleGroupImperial: 'İmperial Mimari',
  measureScalePreset1to100: '1:100 (Metrik Kat Planı)',
  measureScalePreset1to50: '1:50 (İç Mekan / Oda Detayı)',
  measureScalePreset1to200: '1:200 (Vaziyet Planı)',
  measureScalePreset1to500: '1:500 (Genel Yerleşim)',
  measureScalePreset1to20: '1:20 (Doğrama / Görünüş)',
  measureScalePreset1to1Mm: '1:1 (Gerçek Kağıt mm)',
  measureScalePresetQuarterIn: '1/4" = 1\'-0" (1:48 Mimari)',
  measureScalePresetEighthIn: '1/8" = 1\'-0" (1:96 Mimari)',
  measureScalePresetHalfIn: '1/2" = 1\'-0" (1:24 Mimari)',
  measureScalePresetOneIn10Ft: '1" = 10\'-0" (Altyapı)',
  measureScalePreset1to1In: '1:1 (Gerçek Kağıt inç)',
  measureUnitSelectTitle: 'Görüntülenen Ölçü Birimi',
  measureAllPagesBtn: 'Tüm Syf',
  measureAllPagesTitle: "Bu sayfanın ölçeğini ve birimini PDF'teki tüm sayfalara uygulayın",
  measureCountCatSelectTitle: 'Etkin Sayım Kategorisi',
  measureCatOutlets: 'Prizler',
  measureCatLights: 'Aydınlatma',
  measureCatDoors: 'Kapılar',
  measureCatWindows: 'Pencereler',
  measureCatSprinklers: 'Yangın / HVAC',
  measureCatFixtures: 'Armatürler',
  measureNewCatPlaceholder: 'Kategori…',
  measureNewCatBtn: 'Yeni',
  measureNewCatTitle: 'Yeni Sayım Kategorisi oluşturun',
  measureMarkupColorTitle: 'İşaretleme rengi {hex}',
  measureTakeoffBtn: 'Metraj ({count})',
  measureTakeoffBtnTitle: 'Metraj ve Sayım Cetveli Panelini Açın',
  measureExportCsvTitle: 'Metraj ve Sayımları .CSV olarak dışa aktarın',
  measureExportXlsxTitle: '2 Sayfalı Metraj Çalışma Kitabını (.XLSX) dışa aktarın',
  measureClearPageTitle: 'Geçerli sayfadaki ölçümleri temizleyin',
  measureBurnPdfBtn: "PDF'e İşle",
  measureBurnPdfTitle: "Vektör ölçüleri, alanları ve sayım pimlerini PDF'e kalıcı olarak işleyin",
  measureHudRefSpan: 'Referans aralığı: {value} {unit} ({pts} pt)',
  measureHudPathPreview: 'Hat: {value} (bitirmek için çift tıklayın)',
  measurePinTitle: '{category} #{num} (Seçmek için tıklayın, silmek için Del)',
  measureOrthoBadge: 'DİK',
  measureFinishArea: 'Alanı Bitir (Enter)',
  measureFinishPath: 'Hattı Bitir (Enter)',
  measureCancel: 'İptal',
  measureCalPopoverTitle: 'Gerçek Dünya Mesafesini Ayarlayın',
  measureCalApplyPage: 'Sayfaya Uygula',
  measureCalAllPages: 'Tüm Sayfalar',
  measureClose: 'Kapat',
  measureDefaultRoomLabel: 'Oda {num}',
  measureDefaultPathLabel: 'Hat {num}',
  measureDefaultDimLabel: 'Mesafe {num}',
  measureDefaultAngleLabel: 'Açı {num}',
  measureTakeoffHeading: 'Metraj Cetveli ({count})',
  measureCountTalliesHeading: 'SAYIMLAR (TOPLAM {count})',
  measureActivateCatTitle: 'Bu sayım kategorisini etkinleştirmek için tıklayın',
  measureGeometryTotalsHeading: 'GEOMETRİ TOPLAMLARI',
  measureTotalAreaLabel: 'Toplam Alan',
  measureTotalLinearLabel: 'Toplam Uzunluk',
  measureTakeoffEmpty:
    'Ölçüme başlamak için araç çubuğundan Uzunluk, Alan, Hat, Açı veya Sayım aracını seçip plan üzerine tıklayın.',
  measurePageShort: 'S.{page}',
  measureDeleteItemTitle: 'Ölçümü sil',
  measureTakeoffExportCsv: '.CSV Dışa Aktar',
  measureTakeoffExportXlsx: '.XLSX Dışa Aktar',
  measureToastExportCsv: 'Metraj cetveli "{file}" dışa aktarıldı',
  measureToastExportXlsx: '2 sayfalı Excel metrajı "{file}" dışa aktarıldı',

  // QrStudioModal (qr*)
  qrTitle: 'Vektör QR Kod Oluşturucu ve PDF Damgalayıcı',
  qrSubtitle:
    "%100 yerel ISO/IEC 18004 Reed-Solomon QR kodlayıcı — PDF'lere net vektör modüller damgalayın veya SVG/PNG aktarın",
  qrClose: 'Kapat',
  qrDefaultCaption: 'KODU TARAYIN',
  qrTabUrl: 'URL / Bağlantı',
  qrTabDocId: 'Belge Doğrulama Kimliği',
  qrTabWifi: 'Wi-Fi Erişimi',
  qrTabVcard: 'vCard Kişisi',
  qrTabText: 'Düz Metin',
  qrFieldTargetUrl: 'Hedef URL',
  qrFieldDocRef: 'Belge Referansı / Özet Metni',
  qrFieldPlainText: 'QR Metin İçeriği',
  qrPayloadPlaceholder: 'URL veya doğrulama içeriğini girin…',
  qrWifiSsidLabel: 'Wi-Fi Ağ Adı (SSID)',
  qrWifiSecurityLabel: 'Güvenlik',
  qrWifiSecurityOpen: 'Açık (Şifresiz)',
  qrWifiPasswordLabel: 'Wi-Fi Şifresi',
  qrVcardFullName: 'Ad Soyad',
  qrVcardOrg: 'Şirket / Kurum',
  qrVcardPhone: 'Telefon',
  qrVcardEmail: 'E-posta',
  qrStampPositionLabel: 'Damga Konumu',
  qrPosBottomRight: 'Sağ Alt',
  qrPosBottomLeft: 'Sol Alt',
  qrPosTopRight: 'Sağ Üst',
  qrPosTopLeft: 'Sol Üst',
  qrPosCenter: 'Sayfa Ortası',
  qrTargetPagesLabel: 'Hedef Sayfalar',
  qrScopeCurrentPage: 'Geçerli Sayfa (Sayfa {page})',
  qrScopeFirstPage: 'Yalnızca İlk Sayfa (Kapak)',
  qrScopeLastPage: 'Yalnızca Son Sayfa (Onay)',
  qrScopeSelectedPages: 'Seçili Sayfalar ({count})',
  qrScopeAllPages: 'Tüm Sayfalar ({count})',
  qrPhysicalSizeLabel: 'Fiziksel Boyut ({size} mm)',
  qrPageMarginLabel: 'Sayfa Kenar Boşluğu ({margin} mm)',
  qrEccLabel: 'Hata Düzeltme',
  qrEccLow: 'Düşük (%7 kurtarma)',
  qrEccMedium: 'Orta (%15 — Standart)',
  qrEccQuartile: 'Yüksek-Orta (%25 — Baskı)',
  qrEccHigh: 'Yüksek (%30 — Maks. Dayanıklılık)',
  qrModuleColorLabel: 'QR Modül Rengi',
  qrCaptionLabel: 'QR Altı İsteğe Bağlı Etiket',
  qrCaptionPlaceholder: 'örn. KODU TARAYIN (istemiyorsanız boş bırakın)',
  qrWhiteBackdropLabel: 'Beyaz Sessiz Bölge Kartını Dahil Et',
  qrPreviewHeading: 'Canlı Taranabilir Vektör Önizleme',
  qrPreviewMeta: 'ISO Sürüm {version} ({size}×{size} modül, ECC-{ecc})',
  qrPreviewEmpty: 'QR kodu önizlemek için içeriği düzenleyin',
  qrPreviewTip:
    "Taramayı test etmek için telefon kameranızı bu önizlemeye tutun. PDF'e Vektör QR Damgala gerçek PDF vektör dikdörtgenleri yazar; Sürüklenebilir Yerleştir ise sayfada serbestçe taşımanıza olanak tanır.",
  qrPayloadLength: 'Veri uzunluğu: {bytes} UTF-8 bayt',
  qrDraggableLabel: 'QR Kodu ({type})',
  qrPlaceDraggableBtn: 'Sayfaya Sürüklenebilir Yerleştir',
  qrPlaceDraggableTitle: 'Geçerli sayfaya serbestçe taşınabilir ve boyutlandırılabilir öğe olarak bırakın',
  qrStampBtn: "PDF'e Vektör QR Damgala",
  qrStampingBtn: 'Damgalanıyor…',
  qrErrPayloadTooLong:
    'QR içeriği çok uzun (~500 bayt üzeri). Metni kısaltın veya Hata Düzeltme düzeyini L yapın.',
  qrErrStampFailed: 'QR damgalama başarısız oldu.',
  qrStampedSummaryOne: '{count} sayfaya vektör QR (v{version}) damgalandı',
  qrStampedSummaryMany: '{count} sayfaya vektör QR (v{version}) damgalandı',
  qrStampedSuccess: '{summary} — her yakınlaştırmada sonsuz netlik!',
  qrToastExportSvg: 'Net vektör QR (.SVG) dışa aktarıldı',
  qrToastExportPng: 'Yüksek çözünürlüklü QR (.PNG) dışa aktarıldı',

  // DirectEditOverlay (directEdit*)
  directEditErrInvalidImage: 'Geçersiz görsel',
  directEditDefaultTextBlock: 'Yeni Düzenlenebilir Metin Bloğu',
  directEditUndoRedoGroup: 'Doğrudan Düzenleme Geri Al ve Yinele',
  directEditUndo: 'Doğrudan Düzenlemeyi Geri Al (Ctrl+Z)',
  directEditUndoWithSteps: 'Doğrudan Düzenlemeyi Geri Al (Ctrl+Z) — {count} adım',
  directEditRedo: 'Doğrudan Düzenlemeyi Yinele (Ctrl+Y / Ctrl+Shift+Z)',
  directEditInspecting: 'İnceleniyor…',
  directEditPendingOne: '{count} düzenleme',
  directEditPendingMany: '{count} düzenleme',
  directEditCloseInspector: 'Denetçiyi Kapat',
  directEditFontSans: 'Düz (Helvetica)',
  directEditFontSerif: 'Tırnaklı (Times)',
  directEditFontMono: 'Sabit Genişlik (Courier)',
  directEditSizePt: 'Boyut (pt)',
  directEditColor: 'Renk',
  directEditBold: 'Kalın',
  directEditItalic: 'İtalik',
  directEditAlignTextLeft: 'Sola Hizala',
  directEditAlignTextCenter: 'Ortala',
  directEditAlignTextRight: 'Sağa Hizala',
  directEditImageHeading: 'Görsel',
  directEditReplaceImage: 'Görseli Değiştir',
  directEditShapeFill: 'Dolgu',
  directEditShapeBorder: 'Kenarlık',
  directEditAlignLeftEdges: 'Sol Kenarları Hizala',
  directEditAlignPageLeft: 'Sayfa Soluna Hizala',
  directEditAlignCenterH: 'Yatay Merkezleri Hizala',
  directEditCenterHorizontally: 'Yatay Ortala',
  directEditAlignRightEdges: 'Sağ Kenarları Hizala',
  directEditAlignPageRight: 'Sayfa Sağına Hizala',
  directEditAlignTopEdges: 'Üst Kenarları Hizala',
  directEditAlignPageTop: 'Sayfa Üstüne Hizala',
  directEditAlignCenterV: 'Dikey Merkezleri Hizala',
  directEditCenterVertically: 'Dikey Ortala',
  directEditAlignBottomEdges: 'Alt Kenarları Hizala',
  directEditAlignPageBottom: 'Sayfa Altına Hizala',
  directEditMatchWidth: 'Genişliği Eşitle',
  directEditMatchHeight: 'Yüksekliği Eşitle',
  directEditDistributeH: 'Yatay Dağıt',
  directEditDistributeV: 'Dikey Dağıt',
  directEditOpacity: 'Opaklık',
  directEditRotate90: '90° Döndür',
  directEditBringToFront: 'Öne getir',
  directEditSendToBack: 'Arkaya gönder',
  directEditDuplicate: 'Çoğalt (Ctrl+D)',
  directEditDelete: 'Sil (Del)',
  directEditVectorAlt: 'Vektör öğe',
  directEditQuickEditText: 'Metni Düzenle',
  directEditResizeImageTitle: 'Boyutlandırmak için sürükleyin (serbest oran için Shift basılı tutun)',
  directEditResizeBoxTitle: 'Çerçeveyi veya metin akış genişliğini değiştirmek için sürükleyin',

  // FormBuilderOverlay (form*)
  formInkBlack: 'Koyu Siyah',
  formInkBlue: 'Kalem Mavisi',
  formInkGreen: 'Onay Yeşili',
  formInkRed: 'Koyu Kırmızı',
  formStampCheck: 'Onay İşareti (✓)',
  formStampCross: 'Çarpı (✕)',
  formStampDot: 'Radyo Noktası (●)',
  formStampDate: 'Bugünün Tarihi',
  formStampInitials: 'Baş Harfler',
  formStampFreeText: 'Serbest Metin',
  formDefaultOptApproved: 'Onaylandı',
  formDefaultOptPending: 'İnceleme Bekliyor',
  formDefaultOptRejected: 'Reddedildi',
  formToastSetupProfile:
    'Denetçi panelinden yerel Otomatik Doldurma Profilinizi oluşturun — %100 gizli olarak bu cihazda saklanır!',
  formToastNoMatch:
    "Bu PDF'te eşleşen AcroForm alan adı bulunamadı — Serbest Metin / Tarih / Baş Harf damgası ekleyin veya alanları yeniden adlandırın!",
  formToastAutoFilledOne: 'Yerel profilinizden {count} form alanı otomatik dolduruldu!',
  formToastAutoFilledMany: 'Yerel profilinizden {count} form alanı otomatik dolduruldu!',
  formStampGroupAria: 'Hızlı Doldur ve İmzala Damgaları',
  formStampCheckTitle: 'Hızlı Onay Damgası (✓) — yerleştirmek için sayfada herhangi bir yere tıklayın',
  formStampCrossTitle: 'Hızlı Çarpı Damgası (✕) — yerleştirmek için sayfada herhangi bir yere tıklayın',
  formStampDotTitle: 'Hızlı Nokta Damgası (●) — yerleştirmek için sayfada herhangi bir yere tıklayın',
  formStampInitialsTitle: 'Baş Harfler ({initials})',
  formInkColorTitle: 'Hızlı Doldur ve İmzala Mürekkep Rengi',
  formToastProfileFilledOne: '{count} form alanı otomatik dolduruldu!',
  formToastProfileFilledMany: '{count} form alanı otomatik dolduruldu!',
  formToastProfileSavedNoMatch:
    "Otomatik Doldurma Profili yerel olarak kaydedildi (bu PDF'te eşleşen AcroForm alan adı yok).",
  formToastProfileSaved: 'Otomatik Doldurma Profili bu cihaza yerel olarak kaydedildi.',
  formToastJsonEmpty: 'Dışa aktarılacak etkin form alanı veya adlandırılmış metin damgası yok.',
  formToastJsonExported: '{count} alan değeri "{file}" dosyasına aktarıldı',
  formToastJsonNoMatch:
    "İçe aktarılan JSON {count} anahtar içeriyordu ancak hiçbiri bu PDF'teki alan adlarıyla eşleşmedi.",
  formToastJsonRestoredOne: '"{file}" dosyasından {count} form alanı geri yüklendi!',
  formToastJsonRestoredMany: '"{file}" dosyasından {count} form alanı geri yüklendi!',
  formToastJsonInvalid:
    'Geçersiz JSON dosyası. Anahtar-değer çiftleri veya pullMyDesk form dışa aktarımı bekleniyor.',
  formToastCsvTemplateEmpty:
    'CSV başlıklarının oluşturulabilmesi için önce en az bir Metin Alanı veya Serbest Metin kutusu ekleyin.',
  formToastCsvTemplateDownloaded: 'Toplu CSV şablonu "{file}" indirildi',
  formToastCsvEmpty: 'CSV dosyasında bir başlık satırı ve en az 1 veri satırı bulunmalıdır.',
  formToastCsvLoaded: '"{file}" yüklendi ({rows} satır, {cols} sütun)',
  formToastCsvParseFailed: 'CSV dosyası ayrıştırılamadı.',
  formBatchGenerating: '{done} / {total} PDF oluşturuluyor…',
  formToastBatchDone: '{count} kişiselleştirilmiş PDF toplu doldurulup "{file}" arşivine kaydedildi!',
  formToastBatchFailed: 'Toplu CSV form doldurma başarısız oldu.',
  formCloseInspector: 'Denetçiyi Kapat',
  formAddAcroFieldsHeading: 'AcroForm Alanları Ekle',
  formDefaultFontHelvetica: 'Helvetica (Standart WinAnsi)',
  formSelectedFieldHeading: 'Seçili Alan',
  formDeleteFieldTitle: 'Seçili alanı veya damgayı sil',
  formFieldNameLabel: 'Alan Adı / CSV Sütunu',
  formDropdownOptionsLabel: 'Açılır Liste Seçenekleri (virgülle ayrılmış)',
  formDropdownOptionsPlaceholder: 'Seçenek A, Seçenek B',
  formNoFieldSelectedHint:
    'CSV eşleştirme adını veya seçeneklerini düzenlemek için sayfadaki bir form kutusuna ya da damgaya tıklayın.',
  formProfileFullName: 'Ad Soyad',
  formProfileInitials: 'Baş Harfler',
  formProfileFirstName: 'Ad',
  formProfileLastName: 'Soyad',
  formProfileEmail: 'E-posta',
  formProfilePhone: 'Telefon',
  formProfileCompany: 'Şirket / Kurum',
  formProfileJobTitle: 'Unvan',
  formProfileAddress: 'Açık Adres',
  formProfileCity: 'Şehir',
  formProfilePostalCode: 'Posta Kodu',
  formProfileCountry: 'Ülke',
  formProfileTaxId: 'Vergi / KDV No',
  formPhFullName: 'Ayşe Yılmaz',
  formPhInitials: 'AY',
  formPhFirstName: 'Ayşe',
  formPhLastName: 'Yılmaz',
  formPhEmail: 'ayse@ornek.com',
  formPhCompany: 'Örnek Teknoloji AŞ',
  formPhJobTitle: 'Baş Mühendis',
  formPhAddress: 'Atatürk Bulvarı No: 12',
  formPhCity: 'Ankara',
  formPhPostalCode: '06100',
  formPhCountry: 'Türkiye',
  formPhTaxId: 'İsteğe bağlı',
  formDateFmtLabel: 'Tarih Damgası Biçimi',
  formDateFmtIso: 'ISO Tarih ({sample})',
  formDateFmtUs: 'ABD ({sample})',
  formDateFmtEu: 'AB ({sample})',
  formSaveAndFillBtn: 'Kaydet ve Şimdi Doldur',
  formSaveProfileBtn: 'Profili Yerel Kaydet',
  formJsonSnapshotHeading: 'Form JSON Anlık Görüntüsü',
  formJsonSnapshotHint:
    'Doldurulan yanıtları yeniden kullanılabilir .json olarak kaydedin veya kayıtlı değerleri bu forma yükleyin.',
  formExportJsonBtn: 'Formu .JSON Dışa Aktar',
  formImportJsonBtn: '.JSON Verisi İçe Aktar…',
  formCsvMergeHeading: 'CSV Toplu Birleştirme (.ZIP)',
  formCsvMergeHint:
    'AcroForm veya yerleştirilmiş {freeText} / {addField} kutularını kullanarak her CSV satırı için 1 kişiselleştirilmiş PDF oluşturun.',
  formDownloadCsvTemplateBtn: 'CSV Şablonunu İndir',
  formUploadCsvBtn: 'Doldurulmuş .CSV Yükle…',
  formCsvMetaOneRow: '{rows} satır · {matched}/{total} sütun eşleşti',
  formCsvMetaManyRows: '{rows} satır · {matched}/{total} sütun eşleşti',
  formCsvFilenameColLabel: 'Dosya Adı Sütunu',
  formCsvFilenameRowNum: 'Satır Numarası (001, 002…)',
  formCsvFlattenPdfs: "PDF'leri Düzleştir",
  formCsvGenerateBtn: '{count} PDF Oluştur (.ZIP)',
  formPlaceBanner: '{stamp} yerleştirmek için Sayfa {page} üzerinde bir yere tıklayın (çıkmak için Esc)',
  formDragHandleTitle: '{name} — Konumunu değiştirmek için sürükleyin',
  formStampCheckAria: 'Onay işareti damgası',
  formStampCrossAria: 'Çarpı damgası',
  formStampDotAria: 'Radyo noktası damgası',
  formStampDatePlaceholder: 'GGGG-AA-GG',
  formStampInitialsPlaceholder: 'İS',
  formStampTextPlaceholder: 'Metin yazın…',
  formResizeHandleTitle: 'Alanı veya damgayı yeniden boyutlandırın',
};

export const m2De: M2Dictionary = {
  // WorkspaceErrorBoundary (err*)
  errUnexpected: 'Unerwarteter Fehler',
  errBoundaryHeading: '{area}: Ein Fehler ist aufgetreten',
  errBoundaryBody:
    'Ihr PDF-Dokument und Ihre lokalen Daten sind sicher. Stellen Sie diese Ansicht wieder her oder kehren Sie zur Seitenübersicht zurück, ohne die App neu zu starten.',
  errTechnicalDetails: 'Technische Details',
  errRecoverRetry: 'Wiederherstellen & erneut versuchen',
  errReturnOverview: 'Zur Übersicht zurückkehren',
  errLoadingStudio: 'Studio wird geladen…',

  // RedactionOverlay (redact*)
  redactSearchPlaceholder: 'Text auf allen Seiten suchen…',
  redactMarkAll: 'Alle markieren',
  redactAutoFindPii: 'PII automatisch finden:',
  redactPiiEmails: 'E-Mails',
  redactPiiPhones: 'Telefonnummern',
  redactPiiAmounts: '€ Beträge',
  redactBlackout: 'Schwärzen',
  redactWhiteout: 'Weißen',
  redactStampPlaceholder: 'Stempel (z. B. GESCHWÄRZT)',
  redactStampTitle: 'Optionaler Hinweistext, der dauerhaft auf das geschwärzte Feld gebrannt wird',
  redactDragHint: 'Auf der Seite ziehen, um einen Bereich dauerhaft zu entfernen',
  redactMarkSingular: '{count} Markierung',
  redactMarkPlural: '{count} Markierungen',
  redactClear: 'Leeren',
  redactBurnTitle: 'Darunterliegende Text-Tokens und Bildpixel in markierten Bereichen dauerhaft vernichten',
  redactBurnBtn: 'Schwärzungen anwenden ({count})',
  redactZoneMarkedTitle: 'Für unwiderrufliche Pixel- und Stream-Entfernung markiert',
  redactRemoveMarkTitle: 'Schwärzungsmarkierung entfernen',

  // SignatureCreatorModal (sigModal*)
  sigModalInkMidnight: 'Mitternachtstinte',
  sigModalInkRoyalBlue: 'Königsblau',
  sigModalInkCrimson: 'Karmesintinte',
  sigModalDefaultName: 'Meine Signatur',
  sigModalSavedDefaultName: 'Gespeicherte Signatur',
  sigModalErrNoInk: 'Keine dunkle Signaturtinte im Bild erkannt. Versuchen Sie ein kontrastreicheres Foto.',
  sigModalErrReadImage: 'Hochgeladenes Bild konnte nicht gelesen werden.',
  sigModalErrDrawFirst: 'Bitte zeichnen Sie zuerst Ihre Signatur auf das Feld.',
  sigModalErrEnterName: 'Bitte geben Sie Ihren Namen oder Ihre Initialen ein.',
  sigModalErrChooseImage: 'Bitte wählen Sie zuerst ein Signaturbild aus.',
  sigModalErrGenerate: 'Signaturbild konnte nicht erstellt werden.',
  sigModalTitle: 'Lokale Signatur erstellen & speichern',
  sigModalCloseTitle: 'Schließen',
  sigModalTabDraw: 'Zeichnen',
  sigModalTabType: 'Tippen',
  sigModalTabUpload: 'Scan hochladen',
  sigModalLabelField: 'Bezeichnung',
  sigModalLabelPlaceholder: 'z. B. Vollständige Signatur, Initialen',
  sigModalInkColor: 'Tintenfarbe',
  sigModalClearPad: 'Leeren',
  sigModalTypePlaceholder: 'Geben Sie Ihren vollständigen Namen oder Ihre Initialen ein…',
  sigModalFontCursive: 'Handschrift',
  sigModalFontSerif: 'Klassische Serifenschrift',
  sigModalFontMono: 'Initialen Mono',
  sigModalTypePreview: 'Signaturvorschau',
  sigModalUploadHint:
    'Foto oder Scan einer handschriftlichen Signatur wählen (Hintergrund wird lokal entfernt)',
  sigModalUploadPreviewAlt: 'Vorschau der extrahierten Signatur',
  sigModalPrivacyNote: '100 % lokal auf diesem Gerät gespeichert (niemals hochgeladen).',
  sigModalCancel: 'Abbrechen',
  sigModalSaveBtn: 'Im lokalen Tresor speichern',

  // SignatureVaultPanel (sigVault*)
  sigVaultTitle: 'Verschlüsselter Signaturtresor',
  sigVaultClosePanelTitle: 'Bereich schließen',
  sigVaultEncryptedAtRest: 'Im Ruhezustand mit {cipher} verschlüsselt',
  sigVaultLockNowTitle: 'Signaturen und private X.509-Schlüssel sofort sperren',
  sigVaultLockBtn: 'Sperren',
  sigVaultSubDeviceKey: 'Mit nicht-exportierbarem Geräteschlüssel versiegelt · kein Klartext auf dem Datenträger',
  sigVaultSubPassphraseUnlocked: 'Durch Master-Passphrase geschützt (PBKDF2-SHA256 210K)',
  sigVaultSubPassphraseLocked: 'Gesperrt · Master-Passphrase eingeben, um Signaturen & Schlüssel zu entschlüsseln',
  sigVaultSetPassphraseBtn: 'Master-Passphrase festlegen',
  sigVaultSwitchDeviceKeyBtn: 'Auf Geräteschlüssel wechseln',
  sigVaultNewPassphrasePlaceholder: 'Neue Master-Passphrase (min. 6 Zeichen)',
  sigVaultConfirmPassphrasePlaceholder: 'Master-Passphrase bestätigen',
  sigVaultReencrypting: 'Wird neu verschlüsselt…',
  sigVaultEncryptWithPassphraseBtn: 'Tresore mit Passphrase verschlüsseln',
  sigVaultCurrentPassphrasePlaceholder: 'Aktuelle Master-Passphrase',
  sigVaultUpdating: 'Wird aktualisiert…',
  sigVaultConfirmDeviceKeyBtn: 'Wechsel zu Geräteschlüssel bestätigen',
  sigVaultLockedTitle: 'Tresor ist verschlüsselt & gesperrt',
  sigVaultLockedDesc:
    'Geben Sie Ihre Master-Passphrase ein, um visuelle Signaturen, behördliche .p12/.pfx-Identitäten und private X.509-Schlüssel im Arbeitsspeicher zu entschlüsseln.',
  sigVaultUnlockPlaceholder: 'Master-Tresor-Passphrase eingeben…',
  sigVaultDecrypting: 'Wird entschlüsselt…',
  sigVaultUnlockBtn: 'Tresor entsperren',
  sigVaultSubtitle:
    'Klicken Sie auf eine gespeicherte Signatur, um sie auf Seite {page} zu stempeln, oder nutzen Sie die kryptografische Behörden- / eIDAS-QES-Signatur.',
  sigVaultNewSigBtn: 'Neue visuelle Signatur',
  sigVaultGovSignTitle:
    'Mit behördlicher .p12/.pfx-Datei, eIDAS PAdES-B, türkischer e-İmza / deutscher QES / US-PIV-Smartcard signieren',
  sigVaultGovSignBtn: 'Behörde / eIDAS / X.509 e-Sign…',
  sigVaultAntiCopyTitle: 'Kopierschutz-Signaturschild',
  sigVaultPresetNotary: 'Notar',
  sigVaultPresetGuilloche: 'Guilloche',
  sigVaultPresetForensic: 'Forensisch',
  sigVaultPurposePlaceholder: 'Zweckbindung (z. B. NUR FÜR MIETVERTRAG · NICHT WIEDERVERWENDBAR)',
  sigVaultFuseRasterLabel: 'Beim Fixieren mit Seitenpixeln verschmelzen (verhindert PNG-Extraktion)',
  sigVaultInspectTitle:
    'Laden Sie ein zugeschnittenes Signatur-PNG hoch, um zu prüfen, ob ein verborgenes forensisches pullMyDesk-Wasserzeichen enthalten ist',
  sigVaultInspectBtn: 'Verdächtiges Signatur-PNG prüfen…',
  sigVaultForensicVerified: '✓ Verborgenes forensisches Wasserzeichen verifiziert',
  sigVaultForensicCrcMismatch: '⚠ Forensisches Tag gefunden (CRC-Abweichung)',
  sigVaultForensicUnknownDoc: 'Unbekannt',
  sigVaultForensicDoc: 'Dokument: {doc}',
  sigVaultForensicHashDate: 'Hash: #{hash} · Datum: {date}',
  sigVaultForensicPurpose: 'Zweck: {purpose}',
  sigVaultForensicNone: 'In diesem Bild wurde kein unsichtbares forensisches pullMyDesk-Wasserzeichen erkannt.',
  sigVaultPlacedOne: '{count} Signatur im Dokument platziert',
  sigVaultPlacedMany: '{count} Signaturen im Dokument platziert',
  sigVaultFlattenAllBtn: 'Alle fixieren',
  sigVaultEmptyTitle: 'Noch keine gespeicherten Signaturen.',
  sigVaultEmptyDesc: 'Erstellen Sie oben eine Signatur — AES-256-GCM-verschlüsselt auf diesem Gerät gespeichert.',
  sigVaultPlaceTitle: '„{name}“ auf Seite {page} platzieren',
  sigVaultClickToPlace: 'Klicken, um auf Seite {page} zu platzieren',
  sigVaultDeleteTitle: 'Aus verschlüsseltem Tresor entfernen',
  sigVaultSyncTitle: 'Verschlüsselter Gerätesync',
  sigVaultBackupTitle: 'AES-256-GCM-verschlüsselte .pdfvault-Datei exportieren',
  sigVaultBackupBtn: 'Sichern',
  sigVaultRestoreTitle: 'Signaturen aus verschlüsselter .pdfvault-Datei wiederherstellen',
  sigVaultRestoreBtn: 'Wiederherstellen',
  sigVaultSyncPassphrasePlaceholder: 'Passphrase der Sicherungsdatei (min. 4 Zeichen)',
  sigVaultEncryptSaveBtn: 'Verschlüsseln & .pdfvault speichern',
  sigVaultChooseDecryptBtn: '.pdfvault wählen & entschlüsseln',
  sigVaultSyncExported: 'AES-256-GCM-.pdfvault exportiert!',
  sigVaultSyncImportedOne: '{count} verschlüsselte Signatur importiert!',
  sigVaultSyncImportedMany: '{count} verschlüsselte Signaturen importiert!',
  sigVaultMsgEnabledPassphrase:
    'Signaturen & Schlüssel mit PBKDF2-SHA256 (210K) + AES-256-GCM neu verschlüsselt.',
  sigVaultMsgSwitchedDeviceKey:
    'Auf automatischen nicht-exportierbaren Geräteschlüssel (AES-256-GCM) umgestellt.',
  sigVaultErrPassphraseMin4: 'Bitte wählen Sie eine Passphrase mit mindestens 4 Zeichen.',
  sigVaultErrPassphraseMin6: 'Verwenden Sie mindestens 6 Zeichen für Ihre Master-Tresor-Passphrase.',
  sigVaultErrPassphraseMismatch: 'Passphrasen stimmen nicht überein.',
  sigVaultErrExportFailed: 'Tresorexport fehlgeschlagen.',
  sigVaultErrInvalidFormat: 'Ungültiges .pdfvault-Dateiformat.',
  sigVaultErrBadHeader: 'Unbekannter Tresor-Backup-Header.',
  sigVaultErrMalformedPayload: 'Fehlerhafte Tresor-Nutzdaten.',
  sigVaultErrDecryptFailed: 'Entschlüsselung fehlgeschlagen — falsche Passphrase oder beschädigte Sicherungsdatei.',
  sigVaultErrIncorrectPassphrase: 'Falsche Passphrase.',
  sigVaultErrEnableLock: 'Passphrase-Sperre konnte nicht aktiviert werden.',
  sigVaultErrIncorrectCurrentPassphrase: 'Aktuelle Passphrase ist falsch.',

  // MeasurementOverlay (measure*)
  measureToolCalibrate: 'Kalibrieren',
  measureToolCalibrateTitle:
    'Klicken Sie 2 Punkte auf einer bekannten Wand oder Maßstabsleiste an, um den Maßstab zu kalibrieren',
  measureToolLength: 'Länge',
  measureToolLengthTitle: 'Kalibriertes 2-Punkt-Längenmaß (Shift halten für 0°/45°/90°-Ortho-Fang)',
  measureToolArea: 'Fläche',
  measureToolAreaTitle: 'Polygonale Raumfläche & Umfang (Doppelklick oder Enter zum Schließen)',
  measureToolPath: 'Pfad',
  measureToolPathTitle: 'Mehrteiliger Pfad / Wand- / Leitungsumfang',
  measureToolAngle: 'Winkel',
  measureToolAngleTitle: '3-Punkt-Winkelmesser (Schenkel A → Scheitel → Schenkel B)',
  measureToolCount: 'Zählen',
  measureToolCountTitle: 'Auf Planelemente klicken, um nummerierte Zählmarken (1, 2, 3…) zu setzen',
  measureScalePresetTitle: 'Zeichnungsmaßstab-Vorgabe (oder 2-Punkt-Kalibrierung nutzen)',
  measureScaleCustomLabel: 'Kalibriert ({value})',
  measureScaleGroupMetric: 'Metrische Maßstäbe',
  measureScaleGroupImperial: 'Imperiale Architekturmaßstäbe',
  measureScalePreset1to100: '1:100 (Metrischer Grundriss)',
  measureScalePreset1to50: '1:50 (Innenraum / Raumdetail)',
  measureScalePreset1to200: '1:200 (Lageplan)',
  measureScalePreset1to500: '1:500 (Übersichtsplan)',
  measureScalePreset1to20: '1:20 (Detail / Ansicht)',
  measureScalePreset1to1Mm: '1:1 (Originalgröße mm)',
  measureScalePresetQuarterIn: '1/4" = 1\'-0" (1:48 Arch.)',
  measureScalePresetEighthIn: '1/8" = 1\'-0" (1:96 Arch.)',
  measureScalePresetHalfIn: '1/2" = 1\'-0" (1:24 Arch.)',
  measureScalePresetOneIn10Ft: '1" = 10\'-0" (Tiefbau)',
  measureScalePreset1to1In: '1:1 (Originalgröße Zoll)',
  measureUnitSelectTitle: 'Angezeigte Maßeinheit',
  measureAllPagesBtn: 'Alle Seiten',
  measureAllPagesTitle: 'Maßstab und Einheit dieser Seite auf alle PDF-Seiten anwenden',
  measureCountCatSelectTitle: 'Aktive Zählkategorie',
  measureCatOutlets: 'Steckdosen',
  measureCatLights: 'Leuchten',
  measureCatDoors: 'Türen',
  measureCatWindows: 'Fenster',
  measureCatSprinklers: 'Brandschutz / HLK',
  measureCatFixtures: 'Armaturen',
  measureNewCatPlaceholder: 'Kategorie…',
  measureNewCatBtn: 'Neu',
  measureNewCatTitle: 'Neue Zählkategorie erstellen',
  measureMarkupColorTitle: 'Markierungsfarbe {hex}',
  measureTakeoffBtn: 'Aufmaß ({count})',
  measureTakeoffBtnTitle: 'Mengenermittlungs- & Zählbereich öffnen',
  measureExportCsvTitle: 'Mengenermittlung & Zählwerte als .CSV exportieren',
  measureExportXlsxTitle: '2-Blatt-Mengenaufmaß als Arbeitsmappe (.XLSX) exportieren',
  measureClearPageTitle: 'Messungen auf aktueller Seite löschen',
  measureBurnPdfBtn: 'In PDF einbrennen',
  measureBurnPdfTitle: 'Vektormaße, Flächen und Zählmarken dauerhaft ins PDF einbrennen',
  measureHudRefSpan: 'Referenzstrecke: {value} {unit} ({pts} pt)',
  measureHudPathPreview: 'Pfad: {value} (Doppelklick zum Beenden)',
  measurePinTitle: '{category} Nr. {num} (Klicken zum Auswählen, Entf zum Löschen)',
  measureOrthoBadge: 'ORTHO-FANG',
  measureFinishArea: 'Fläche abschließen (Enter)',
  measureFinishPath: 'Pfad abschließen (Enter)',
  measureCancel: 'Abbrechen',
  measureCalPopoverTitle: 'Reale Entfernung festlegen',
  measureCalApplyPage: 'Auf Seite anwenden',
  measureCalAllPages: 'Alle Seiten',
  measureClose: 'Schließen',
  measureDefaultRoomLabel: 'Raum {num}',
  measureDefaultPathLabel: 'Pfad {num}',
  measureDefaultDimLabel: 'Strecke {num}',
  measureDefaultAngleLabel: 'Winkel {num}',
  measureTakeoffHeading: 'Mengenermittlung ({count})',
  measureCountTalliesHeading: 'ZÄHLUNGEN ({count} GESAMT)',
  measureActivateCatTitle: 'Klicken, um diese Zählkategorie zu aktivieren',
  measureGeometryTotalsHeading: 'GEOMETRIE-SUMMEN',
  measureTotalAreaLabel: 'Gesamtfläche',
  measureTotalLinearLabel: 'Gesamtlänge',
  measureTakeoffEmpty:
    'Wählen Sie Länge, Fläche, Pfad, Winkel oder Zählen in der Symbolleiste und klicken Sie in Ihren Plan.',
  measurePageShort: 'S. {page}',
  measureDeleteItemTitle: 'Messung löschen',
  measureTakeoffExportCsv: '.CSV exportieren',
  measureTakeoffExportXlsx: '.XLSX exportieren',
  measureToastExportCsv: 'Mengenermittlung "{file}" exportiert',
  measureToastExportXlsx: '2-Blatt-Excel-Aufmaß "{file}" exportiert',

  // QrStudioModal (qr*)
  qrTitle: 'Vektor-QR-Code-Generator & PDF-Stempel',
  qrSubtitle:
    '100 % lokaler ISO/IEC 18004 Reed-Solomon-QR-Encoder — gestochen scharfe Vektor-QR-Codes ins PDF stempeln oder als SVG/PNG speichern',
  qrClose: 'Schließen',
  qrDefaultCaption: 'CODE SCANNEN',
  qrTabUrl: 'URL / Weblink',
  qrTabDocId: 'Dokumenten-Prüf-ID',
  qrTabWifi: 'WLAN-Zugang',
  qrTabVcard: 'vCard-Kontakt',
  qrTabText: 'Klartext',
  qrFieldTargetUrl: 'Ziel-URL',
  qrFieldDocRef: 'Dokumentreferenz / Hash-Zeichenfolge',
  qrFieldPlainText: 'QR-Textinhalt',
  qrPayloadPlaceholder: 'URL oder Prüfdaten eingeben…',
  qrWifiSsidLabel: 'WLAN-Netzwerkname (SSID)',
  qrWifiSecurityLabel: 'Sicherheit',
  qrWifiSecurityOpen: 'Offen (ohne Passwort)',
  qrWifiPasswordLabel: 'WLAN-Passwort',
  qrVcardFullName: 'Vollständiger Name',
  qrVcardOrg: 'Unternehmen / Firma',
  qrVcardPhone: 'Telefon',
  qrVcardEmail: 'E-Mail',
  qrStampPositionLabel: 'Stempelposition',
  qrPosBottomRight: 'Unten rechts',
  qrPosBottomLeft: 'Unten links',
  qrPosTopRight: 'Oben rechts',
  qrPosTopLeft: 'Oben links',
  qrPosCenter: 'Seitenmitte',
  qrTargetPagesLabel: 'Zielseiten',
  qrScopeCurrentPage: 'Aktuelle Seite (Seite {page})',
  qrScopeFirstPage: 'Nur erste Seite (Deckblatt)',
  qrScopeLastPage: 'Nur letzte Seite (Abschluss)',
  qrScopeSelectedPages: 'Ausgewählte Seiten ({count})',
  qrScopeAllPages: 'Alle Seiten ({count})',
  qrPhysicalSizeLabel: 'Physische Größe ({size} mm)',
  qrPageMarginLabel: 'Seitenrand ({margin} mm)',
  qrEccLabel: 'Fehlerkorrektur',
  qrEccLow: 'Niedrig (7 % Korrektur)',
  qrEccMedium: 'Mittel (15 % — Standard)',
  qrEccQuartile: 'Quartil (25 % — Druck)',
  qrEccHigh: 'Hoch (30 % — Max. Robustheit)',
  qrModuleColorLabel: 'QR-Modulfarbe',
  qrCaptionLabel: 'Optionale Beschriftung unter QR',
  qrCaptionPlaceholder: 'z. B. CODE SCANNEN (leer lassen für keine)',
  qrWhiteBackdropLabel: 'Weiße Ruhezonen-Karte einschließen',
  qrPreviewHeading: 'Scannbare Live-Vektorvorschau',
  qrPreviewMeta: 'ISO-Version {version} ({size}×{size} Module, ECC-{ecc})',
  qrPreviewEmpty: 'Inhalt anpassen, um QR-Code anzuzeigen',
  qrPreviewTip:
    'Richten Sie Ihre Handykamera zum Testen auf diese Vorschau. Vektor-QR stempeln schreibt echte PDF-Vektorrechtecke; Frei platzierbar erlaubt freies Verschieben und Skalieren auf der Seite.',
  qrPayloadLength: 'Nutzdatenlänge: {bytes} UTF-8-Bytes',
  qrDraggableLabel: 'QR-Code ({type})',
  qrPlaceDraggableBtn: 'Frei auf Seite platzieren',
  qrPlaceDraggableTitle: 'Als frei verschiebbares & skalierbares Element auf der aktuellen Seite ablegen',
  qrStampBtn: 'Vektor-QR ins PDF stempeln',
  qrStampingBtn: 'Wird gestempelt…',
  qrErrPayloadTooLong:
    'Der QR-Inhalt ist zu lang (über ~500 Bytes). Kürzen Sie den Text oder wählen Sie Fehlerkorrektur L.',
  qrErrStampFailed: 'QR-Stempeln fehlgeschlagen.',
  qrStampedSummaryOne: 'Vektor-QR (v{version}) auf {count} Seite gestempelt',
  qrStampedSummaryMany: 'Vektor-QR (v{version}) auf {count} Seiten gestempelt',
  qrStampedSuccess: '{summary} — bei jedem Zoom gestochen scharf!',
  qrToastExportSvg: 'Gestochen scharfen Vektor-QR (.SVG) exportiert',
  qrToastExportPng: 'Hochauflösenden QR-Code (.PNG) exportiert',

  // DirectEditOverlay (directEdit*)
  directEditErrInvalidImage: 'Ungültiges Bild',
  directEditDefaultTextBlock: 'Neuer bearbeitbarer Textblock',
  directEditUndoRedoGroup: 'Direktbearbeitung Rückgängig und Wiederholen',
  directEditUndo: 'Direktbearbeitung rückgängig (Strg+Z)',
  directEditUndoWithSteps: 'Direktbearbeitung rückgängig (Strg+Z) — {count} Schritt(e)',
  directEditRedo: 'Direktbearbeitung wiederholen (Strg+Y / Strg+Umschalt+Z)',
  directEditInspecting: 'Wird geprüft…',
  directEditPendingOne: '{count} Änderung',
  directEditPendingMany: '{count} Änderungen',
  directEditCloseInspector: 'Inspektor schließen',
  directEditFontSans: 'Serifenlos (Helvetica)',
  directEditFontSerif: 'Serifen (Times)',
  directEditFontMono: 'Dicktengleich (Courier)',
  directEditSizePt: 'Größe (pt)',
  directEditColor: 'Farbe',
  directEditBold: 'Fett',
  directEditItalic: 'Kursiv',
  directEditAlignTextLeft: 'Linksbündig',
  directEditAlignTextCenter: 'Zentriert',
  directEditAlignTextRight: 'Rechtsbündig',
  directEditImageHeading: 'Bild',
  directEditReplaceImage: 'Bild ersetzen',
  directEditShapeFill: 'Füllung',
  directEditShapeBorder: 'Rahmen',
  directEditAlignLeftEdges: 'Linke Kanten ausrichten',
  directEditAlignPageLeft: 'Am linken Seitenrand ausrichten',
  directEditAlignCenterH: 'Horizontal zentrieren (Auswahl)',
  directEditCenterHorizontally: 'Horizontal zentrieren',
  directEditAlignRightEdges: 'Rechte Kanten ausrichten',
  directEditAlignPageRight: 'Am rechten Seitenrand ausrichten',
  directEditAlignTopEdges: 'Obere Kanten ausrichten',
  directEditAlignPageTop: 'Am oberen Seitenrand ausrichten',
  directEditAlignCenterV: 'Vertikal zentrieren (Auswahl)',
  directEditCenterVertically: 'Vertikal zentrieren',
  directEditAlignBottomEdges: 'Untere Kanten ausrichten',
  directEditAlignPageBottom: 'Am unteren Seitenrand ausrichten',
  directEditMatchWidth: 'Breite angleichen',
  directEditMatchHeight: 'Höhe angleichen',
  directEditDistributeH: 'Horizontal verteilen',
  directEditDistributeV: 'Vertikal verteilen',
  directEditOpacity: 'Deckkraft',
  directEditRotate90: 'Um 90° drehen',
  directEditBringToFront: 'In den Vordergrund',
  directEditSendToBack: 'In den Hintergrund',
  directEditDuplicate: 'Duplizieren (Strg+D)',
  directEditDelete: 'Löschen (Entf)',
  directEditVectorAlt: 'Vektorelement',
  directEditQuickEditText: 'Text bearbeiten',
  directEditResizeImageTitle: 'Zum Skalieren ziehen (Shift für freies Seitenverhältnis halten)',
  directEditResizeBoxTitle: 'Zum Ändern von Rahmengröße und Textumbruch ziehen',

  // FormBuilderOverlay (form*)
  formInkBlack: 'Tiefschwarz',
  formInkBlue: 'Kugelschreiberblau',
  formInkGreen: 'Freigabegrün',
  formInkRed: 'Karmesinrot',
  formStampCheck: 'Häkchen (✓)',
  formStampCross: 'Kreuz (✕)',
  formStampDot: 'Auswahlpunkt (●)',
  formStampDate: 'Heutiges Datum',
  formStampInitials: 'Initialen',
  formStampFreeText: 'Freitext',
  formDefaultOptApproved: 'Genehmigt',
  formDefaultOptPending: 'Prüfung ausstehend',
  formDefaultOptRejected: 'Abgelehnt',
  formToastSetupProfile:
    'Richten Sie Ihr lokales Autofill-Profil im Inspektor ein — 100 % privat auf diesem Gerät gespeichert!',
  formToastNoMatch:
    'Keine passenden AcroForm-Feldnamen in diesem PDF gefunden — setzen Sie Freitext-/Datum-/Initialen-Stempel oder benennen Sie Felder um!',
  formToastAutoFilledOne: '{count} Formularfeld aus Ihrem lokalen Profil automatisch ausgefüllt!',
  formToastAutoFilledMany: '{count} Formularfelder aus Ihrem lokalen Profil automatisch ausgefüllt!',
  formStampGroupAria: 'Schnell-Ausfüll- & Signaturstempel',
  formStampCheckTitle: 'Schnell-Häkchen-Stempel (✓) — zum Platzieren auf die Seite klicken',
  formStampCrossTitle: 'Schnell-Kreuz-Stempel (✕) — zum Platzieren auf die Seite klicken',
  formStampDotTitle: 'Schnell-Punkt-Stempel (●) — zum Platzieren auf die Seite klicken',
  formStampInitialsTitle: 'Initialen ({initials})',
  formInkColorTitle: 'Tintenfarbe für Schnellstempel',
  formToastProfileFilledOne: '{count} Formularfeld automatisch ausgefüllt!',
  formToastProfileFilledMany: '{count} Formularfelder automatisch ausgefüllt!',
  formToastProfileSavedNoMatch:
    'Autofill-Profil lokal gespeichert (keine passenden AcroForm-Feldnamen in diesem PDF).',
  formToastProfileSaved: 'Autofill-Profil lokal auf diesem Gerät gespeichert.',
  formToastJsonEmpty: 'Keine aktiven Formularfelder oder benannten Textstempel zum Exportieren vorhanden.',
  formToastJsonExported: '{count} Feldwert(e) nach "{file}" exportiert',
  formToastJsonNoMatch:
    'Importierte JSON-Datei enthielt {count} Schlüssel, aber keiner passte zu den Feldnamen in diesem PDF.',
  formToastJsonRestoredOne: '{count} Formularfeld aus "{file}" wiederhergestellt!',
  formToastJsonRestoredMany: '{count} Formularfelder aus "{file}" wiederhergestellt!',
  formToastJsonInvalid:
    'Ungültige JSON-Datei. Schlüssel-Wert-Paare oder ein pullMyDesk-Formulardaten-Export erwartet.',
  formToastCsvTemplateEmpty:
    'Fügen Sie zuerst mindestens ein Textfeld oder Freitextfeld hinzu, um CSV-Spaltenköpfe zu erzeugen.',
  formToastCsvTemplateDownloaded: 'CSV-Seriendruckvorlage "{file}" heruntergeladen',
  formToastCsvEmpty: 'Die CSV-Datei muss eine Kopfzeile und mindestens 1 Datenzeile enthalten.',
  formToastCsvLoaded: '"{file}" geladen ({rows} Zeilen, {cols} Spalten)',
  formToastCsvParseFailed: 'CSV-Datei konnte nicht eingelesen werden.',
  formBatchGenerating: 'Erstelle {done} / {total} PDFs…',
  formToastBatchDone: '{count} personalisierte PDFs im Stapel in "{file}" erstellt!',
  formToastBatchFailed: 'CSV-Stapelverarbeitung fehlgeschlagen.',
  formCloseInspector: 'Inspektor schließen',
  formAddAcroFieldsHeading: 'AcroForm-Felder hinzufügen',
  formDefaultFontHelvetica: 'Helvetica (Standard-WinAnsi)',
  formSelectedFieldHeading: 'Ausgewähltes Feld',
  formDeleteFieldTitle: 'Ausgewähltes Feld oder Stempel löschen',
  formFieldNameLabel: 'Feldname / CSV-Spalte',
  formDropdownOptionsLabel: 'Auswahloptionen (kommagetrennt)',
  formDropdownOptionsPlaceholder: 'Auswahl A, Auswahl B',
  formNoFieldSelectedHint:
    'Klicken Sie auf ein Formularfeld oder einen Stempel auf der Seite, um CSV-Zuordnungsname oder Optionen zu bearbeiten.',
  formProfileFullName: 'Vollständiger Name',
  formProfileInitials: 'Initialen',
  formProfileFirstName: 'Vorname',
  formProfileLastName: 'Nachname',
  formProfileEmail: 'E-Mail',
  formProfilePhone: 'Telefon',
  formProfileCompany: 'Unternehmen / Firma',
  formProfileJobTitle: 'Position / Titel',
  formProfileAddress: 'Straße & Hausnummer',
  formProfileCity: 'Stadt',
  formProfilePostalCode: 'Postleitzahl',
  formProfileCountry: 'Land',
  formProfileTaxId: 'Steuer-ID / USt-ID',
  formPhFullName: 'Erika Mustermann',
  formPhInitials: 'EM',
  formPhFirstName: 'Erika',
  formPhLastName: 'Mustermann',
  formPhEmail: 'erika@beispiel.de',
  formPhCompany: 'Mustertechnik GmbH',
  formPhJobTitle: 'Chefingenieurin',
  formPhAddress: 'Musterstraße 12',
  formPhCity: 'Berlin',
  formPhPostalCode: '10115',
  formPhCountry: 'Deutschland',
  formPhTaxId: 'Optional (z. B. USt-IdNr.)',
  formDateFmtLabel: 'Datumsstempel-Format',
  formDateFmtIso: 'ISO-Format ({sample})',
  formDateFmtUs: 'US-Format ({sample})',
  formDateFmtEu: 'EU-Format ({sample})',
  formSaveAndFillBtn: 'Speichern & jetzt ausfüllen',
  formSaveProfileBtn: 'Profil lokal speichern',
  formJsonSnapshotHeading: 'Formular-JSON-Schnappschuss',
  formJsonSnapshotHint:
    'Ausgefüllte Antworten als wiederverwendbare .json-Datei speichern oder gespeicherte Werte in dieses Formular laden.',
  formExportJsonBtn: 'Formular als .JSON exportieren',
  formImportJsonBtn: '.JSON-Daten importieren…',
  formCsvMergeHeading: 'CSV-Seriendruck (.ZIP)',
  formCsvMergeHint:
    'Erzeugt 1 personalisiertes PDF pro CSV-Zeile über AcroForm- oder platzierte {freeText}- / {addField}-Felder.',
  formDownloadCsvTemplateBtn: 'CSV-Vorlage herunterladen',
  formUploadCsvBtn: 'Ausgefüllte .CSV hochladen…',
  formCsvMetaOneRow: '{rows} Zeile · {matched}/{total} Spalten zugeordnet',
  formCsvMetaManyRows: '{rows} Zeilen · {matched}/{total} Spalten zugeordnet',
  formCsvFilenameColLabel: 'Dateinamen-Spalte',
  formCsvFilenameRowNum: 'Zeilennummer (001, 002…)',
  formCsvFlattenPdfs: 'PDFs fixieren',
  formCsvGenerateBtn: '{count} PDFs erzeugen (.ZIP)',
  formPlaceBanner: 'Klicken Sie auf Seite {page}, um {stamp} zu platzieren (Esc zum Beenden)',
  formDragHandleTitle: '{name} — Zum Verschieben ziehen',
  formStampCheckAria: 'Häkchen-Stempel',
  formStampCrossAria: 'Kreuz-Stempel',
  formStampDotAria: 'Auswahlpunkt-Stempel',
  formStampDatePlaceholder: 'JJJJ-MM-TT',
  formStampInitialsPlaceholder: 'EM',
  formStampTextPlaceholder: 'Text eingeben…',
  formResizeHandleTitle: 'Feld oder Stempel skalieren',
};
