use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, GrayImage, RgbImage};
use lopdf::{Dictionary, Document, Object, ObjectId, Stream};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;

struct StartupFileState(Mutex<Option<PathBuf>>);

#[derive(Serialize)]
struct StartupOpenedFile {
    name: String,
    ext: String,
    bytes: Vec<u8>,
}

#[tauri::command]
fn consume_startup_open_file(
    state: tauri::State<'_, StartupFileState>,
) -> Result<Option<StartupOpenedFile>, String> {
    let maybe_path = state
        .0
        .lock()
        .map_err(|_| "Failed to lock startup file state".to_string())?
        .take();

    let Some(path) = maybe_path else {
        return Ok(None);
    };
    if !path.is_file() {
        return Ok(None);
    }

    let name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("Opened-Document.pdf")
        .to_string();
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("pdf")
        .to_ascii_lowercase();
    let bytes = fs::read(&path).map_err(|e| format!("Failed to read startup file: {e}"))?;

    Ok(Some(StartupOpenedFile { name, ext, bytes }))
}

fn vault_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve local app data directory: {e}"))?;
    if !dir.exists() {
        fs::create_dir_all(&dir)
            .map_err(|e| format!("Failed to create local app data directory: {e}"))?;
    }
    Ok(dir.join("signatures_vault.json"))
}

#[tauri::command]
fn load_signature_vault(app: tauri::AppHandle) -> Result<String, String> {
    let path = vault_file_path(&app)?;
    if !path.exists() {
        return Ok("[]".to_string());
    }
    fs::read_to_string(&path).map_err(|e| format!("Failed to read local signature vault: {e}"))
}

#[tauri::command]
fn save_signature_vault(app: tauri::AppHandle, payload: String) -> Result<(), String> {
    let path = vault_file_path(&app)?;
    fs::write(&path, payload.as_bytes())
        .map_err(|e| format!("Failed to write local signature vault: {e}"))
}

#[derive(Serialize)]
struct CompressResponse {
    bytes: Vec<u8>,
    images_processed: usize,
    duplicates_removed: usize,
}

fn paeth(a: i32, b: i32, c: i32) -> u8 {
    let p = a + b - c;
    let pa = (p - a).abs();
    let pb = (p - b).abs();
    let pc = (p - c).abs();
    if pa <= pb && pa <= pc {
        a as u8
    } else if pb <= pc {
        b as u8
    } else {
        c as u8
    }
}

fn unfilter_stream_bytes(
    raw: &[u8],
    dict: &Dictionary,
    fallback_cols: usize,
    fallback_colors: usize,
) -> Option<Vec<u8>> {
    let parms = match dict.get(b"DecodeParms").ok()? {
        Object::Dictionary(d) => d,
        _ => return Some(raw.to_vec()),
    };

    let predictor = parms.get(b"Predictor").ok().and_then(|o| o.as_i64().ok()).unwrap_or(1);
    if predictor <= 1 {
        return Some(raw.to_vec());
    }

    let cols = parms
        .get(b"Columns")
        .ok()
        .and_then(|o| o.as_i64().ok())
        .map(|v| v as usize)
        .unwrap_or(fallback_cols);
    let colors = parms
        .get(b"Colors")
        .ok()
        .and_then(|o| o.as_i64().ok())
        .map(|v| v as usize)
        .unwrap_or(fallback_colors);
    let bpc = parms
        .get(b"BitsPerComponent")
        .ok()
        .and_then(|o| o.as_i64().ok())
        .unwrap_or(8);

    if bpc != 8 || cols == 0 || colors == 0 {
        return None;
    }

    let bpp = colors;
    let row_bytes = cols * colors;

    if predictor == 2 {
        let rows = raw.len() / row_bytes;
        let mut out = raw.to_vec();
        for y in 0..rows {
            let start = y * row_bytes;
            for i in bpp..row_bytes {
                out[start + i] = out[start + i].wrapping_add(out[start + i - bpp]);
            }
        }
        return Some(out);
    }

    if predictor >= 10 {
        let stride = row_bytes + 1;
        if raw.len() < stride {
            return None;
        }
        let rows = raw.len() / stride;
        let mut out = vec![0u8; rows * row_bytes];
        for y in 0..rows {
            let src_start = y * stride;
            let filter_type = raw[src_start];
            let dst_start = y * row_bytes;
            let prev_start = y.saturating_sub(1) * row_bytes;

            for i in 0..row_bytes {
                let byte = raw[src_start + 1 + i];
                let left = if i >= bpp { out[dst_start + i - bpp] } else { 0 };
                let up = if y > 0 { out[prev_start + i] } else { 0 };
                let up_left = if y > 0 && i >= bpp {
                    out[prev_start + i - bpp]
                } else {
                    0
                };

                out[dst_start + i] = match filter_type {
                    1 => byte.wrapping_add(left),
                    2 => byte.wrapping_add(up),
                    3 => byte.wrapping_add(((left as u16 + up as u16) >> 1) as u8),
                    4 => byte.wrapping_add(paeth(left as i32, up as i32, up_left as i32)),
                    _ => byte,
                };
            }
        }
        return Some(out);
    }

    None
}

fn is_smask_opaque(doc: &Document, smask_id: ObjectId) -> (bool, usize) {
    let Ok(Object::Stream(s)) = doc.get_object(smask_id) else {
        return (false, 0);
    };
    let w = s.dict.get(b"Width").ok().and_then(|o| o.as_i64().ok()).unwrap_or(0) as usize;
    let h = s.dict.get(b"Height").ok().and_then(|o| o.as_i64().ok()).unwrap_or(0) as usize;
    let bpc = s.dict.get(b"BitsPerComponent").ok().and_then(|o| o.as_i64().ok()).unwrap_or(8);
    if w == 0 || h == 0 || bpc != 8 {
        return (false, 0);
    }
    let Ok(decompressed) = s.decompressed_content() else {
        return (false, 0);
    };
    let pixels = match unfilter_stream_bytes(&decompressed, &s.dict, w, 1) {
        Some(p) => p,
        None => decompressed,
    };
    if pixels.len() < w * h {
        return (false, 0);
    }
    let all_opaque = pixels[..w * h].iter().all(|&a| a >= 252);
    (all_opaque, s.content.len())
}

fn try_optimize_image_stream(
    doc: &Document,
    stream: &Stream,
    max_dpi: u32,
    jpeg_quality: u8,
    grayscale: bool,
    lossless_only: bool,
) -> Option<Stream> {
    if stream.dict.has(b"Mask") {
        return None;
    }
    if stream
        .dict
        .get(b"ImageMask")
        .ok()
        .and_then(|o| o.as_bool().ok())
        .unwrap_or(false)
    {
        return None;
    }

    let mut can_drop_smask = false;
    let mut smask_saved_bytes = 0usize;
    if let Ok(smask_obj) = stream.dict.get(b"SMask") {
        if let Ok(smask_id) = smask_obj.as_reference() {
            let (opaque, sz) = is_smask_opaque(doc, smask_id);
            if opaque {
                can_drop_smask = true;
                smask_saved_bytes = sz;
            } else {
                return None;
            }
        } else {
            return None;
        }
    }

    let orig_w = stream.dict.get(b"Width").ok()?.as_i64().ok()? as u32;
    let orig_h = stream.dict.get(b"Height").ok()?.as_i64().ok()? as u32;
    let bpc = stream
        .dict
        .get(b"BitsPerComponent")
        .ok()
        .and_then(|o| o.as_i64().ok())
        .unwrap_or(8);

    if orig_w < 24 || orig_h < 24 || bpc != 8 {
        return None;
    }

    let max_axis = ((max_dpi as f64 / 72.0) * 792.0).round().max(180.0) as u32;
    let longest = orig_w.max(orig_h);

    if lossless_only && !can_drop_smask && longest <= max_axis {
        return None;
    }

    let filter_name = stream
        .dict
        .get(b"Filter")
        .ok()
        .and_then(|o| o.as_name_str().ok())
        .unwrap_or("");
    let cs_name = stream
        .dict
        .get(b"ColorSpace")
        .ok()
        .and_then(|o| o.as_name_str().ok())
        .unwrap_or("");

    let dyn_img: DynamicImage = if filter_name == "DCTDecode" {
        image::load_from_memory(&stream.content).ok()?
    } else if (filter_name.is_empty() || filter_name == "FlateDecode")
        && (cs_name == "DeviceRGB" || cs_name == "DeviceGray")
    {
        let raw_dec = if filter_name == "FlateDecode" {
            stream.decompressed_content().ok()?
        } else {
            stream.content.clone()
        };
        let channels = if cs_name == "DeviceRGB" { 3 } else { 1 };
        let pixels = unfilter_stream_bytes(&raw_dec, &stream.dict, orig_w as usize, channels)
            .unwrap_or(raw_dec);
        let needed = (orig_w as usize) * (orig_h as usize) * channels;
        if pixels.len() < needed {
            return None;
        }
        if channels == 3 {
            DynamicImage::ImageRgb8(RgbImage::from_raw(orig_w, orig_h, pixels[..needed].to_vec())?)
        } else {
            DynamicImage::ImageLuma8(GrayImage::from_raw(
                orig_w,
                orig_h,
                pixels[..needed].to_vec(),
            )?)
        }
    } else {
        return None;
    };

    let resized = if longest > max_axis {
        let scale = max_axis as f64 / longest as f64;
        let nw = ((orig_w as f64 * scale).round() as u32).max(1);
        let nh = ((orig_h as f64 * scale).round() as u32).max(1);
        dyn_img.resize_exact(nw, nh, FilterType::Lanczos3)
    } else {
        dyn_img
    };

    let final_img = if grayscale || cs_name == "DeviceGray" {
        DynamicImage::ImageLuma8(resized.to_luma8())
    } else {
        DynamicImage::ImageRgb8(resized.to_rgb8())
    };

    let out_w = final_img.width();
    let out_h = final_img.height();
    let is_luma = matches!(final_img, DynamicImage::ImageLuma8(_));

    let mut jpeg_buf = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut jpeg_buf, jpeg_quality.clamp(10, 98));
    encoder.encode_image(&final_img).ok()?;

    if jpeg_buf.len() >= stream.content.len() + smask_saved_bytes {
        return None;
    }

    let mut new_dict = stream.dict.clone();
    new_dict.set("Type", Object::Name(b"XObject".to_vec()));
    new_dict.set("Subtype", Object::Name(b"Image".to_vec()));
    new_dict.set("Width", Object::Integer(out_w as i64));
    new_dict.set("Height", Object::Integer(out_h as i64));
    new_dict.set("BitsPerComponent", Object::Integer(8));
    new_dict.set(
        "ColorSpace",
        Object::Name(if is_luma {
            b"DeviceGray".to_vec()
        } else {
            b"DeviceRGB".to_vec()
        }),
    );
    new_dict.set("Filter", Object::Name(b"DCTDecode".to_vec()));
    new_dict.remove(b"DecodeParms");
    if can_drop_smask {
        new_dict.remove(b"SMask");
    }

    let mut out_stream = Stream::new(new_dict, jpeg_buf);
    out_stream.allows_compression = false;
    Some(out_stream)
}

fn remap_refs_in_object(obj: &mut Object, remap: &HashMap<ObjectId, ObjectId>) {
    match obj {
        Object::Reference(id) => {
            if let Some(&target) = remap.get(id) {
                *id = target;
            }
        }
        Object::Array(arr) => {
            for item in arr.iter_mut() {
                remap_refs_in_object(item, remap);
            }
        }
        Object::Dictionary(dict) => {
            for (_, val) in dict.iter_mut() {
                remap_refs_in_object(val, remap);
            }
        }
        Object::Stream(stream) => {
            for (_, val) in stream.dict.iter_mut() {
                remap_refs_in_object(val, remap);
            }
        }
        _ => {}
    }
}

#[tauri::command]
fn compress_pdf_bytes(
    bytes: Vec<u8>,
    max_dpi: Option<u32>,
    jpeg_quality: Option<u8>,
    grayscale: Option<bool>,
    strip_metadata: Option<bool>,
    deduplicate_streams: Option<bool>,
    lossless_only: Option<bool>,
) -> Result<CompressResponse, String> {
    let mut doc =
        Document::load_mem(&bytes).map_err(|e| format!("Failed to parse PDF for compression: {e}"))?;

    let dpi = max_dpi.unwrap_or(150);
    let quality = jpeg_quality.unwrap_or(75);
    let to_gray = grayscale.unwrap_or(false);
    let strip_meta = strip_metadata.unwrap_or(true);
    let dedup = deduplicate_streams.unwrap_or(true);
    let lossless = lossless_only.unwrap_or(false);

    // Collect SMask/Mask targets so we don't optimize alpha matte channels independently
    let mut mask_ids = HashSet::new();
    for obj in doc.objects.values() {
        if let Object::Stream(s) = obj {
            for key in [b"SMask".as_slice(), b"Mask".as_slice()] {
                if let Ok(r) = s.dict.get(key).and_then(|o| o.as_reference()) {
                    mask_ids.insert(r);
                }
            }
        }
    }

    let candidate_ids: Vec<ObjectId> = doc
        .objects
        .iter()
        .filter_map(|(&id, obj)| {
            if mask_ids.contains(&id) {
                return None;
            }
            if let Object::Stream(s) = obj {
                if s.dict.get(b"Subtype").ok().and_then(|o| o.as_name_str().ok()) == Some("Image") {
                    return Some(id);
                }
            }
            None
        })
        .collect();

    let mut images_processed = 0usize;
    let mut updates = Vec::new();
    for id in candidate_ids {
        if let Ok(Object::Stream(s)) = doc.get_object(id) {
            if let Some(opt) = try_optimize_image_stream(&doc, s, dpi, quality, to_gray, lossless) {
                updates.push((id, opt));
                images_processed += 1;
            }
        }
    }
    for (id, opt_stream) in updates {
        doc.objects.insert(id, Object::Stream(opt_stream));
    }

    // Deduplicate identical streams across the PDF
    let mut duplicates_removed = 0usize;
    if dedup {
        let mut canonical_by_hash: HashMap<[u8; 32], ObjectId> = HashMap::new();
        let mut remap: HashMap<ObjectId, ObjectId> = HashMap::new();

        let mut ids: Vec<ObjectId> = doc.objects.keys().copied().collect();
        ids.sort_unstable();

        for id in ids {
            if let Some(Object::Stream(s)) = doc.objects.get(&id) {
                if s.content.len() < 128 {
                    continue;
                }
                let mut hasher = Sha256::new();
                let mut keys: Vec<&Vec<u8>> = s
                    .dict
                    .iter()
                    .map(|(k, _)| k)
                    .filter(|k| k.as_slice() != b"Length")
                    .collect();
                keys.sort();
                for k in keys {
                    hasher.update(k);
                    if let Ok(v) = s.dict.get(k) {
                        hasher.update(format!("{v:?}").as_bytes());
                    }
                }
                hasher.update(&s.content);
                let digest: [u8; 32] = hasher.finalize().into();

                if let Some(&existing_id) = canonical_by_hash.get(&digest) {
                    if existing_id != id {
                        remap.insert(id, existing_id);
                        duplicates_removed += 1;
                    }
                } else {
                    canonical_by_hash.insert(digest, id);
                }
            }
        }

        if !remap.is_empty() {
            for obj in doc.objects.values_mut() {
                remap_refs_in_object(obj, &remap);
            }
            remap_refs_in_object(&mut Object::Dictionary(doc.trailer.clone()), &remap);
            for old_id in remap.keys() {
                doc.objects.remove(old_id);
            }
        }
    }

    if strip_meta {
        doc.trailer.remove(b"Info");
        if let Ok(catalog_id) = doc.trailer.get(b"Root").and_then(|o| o.as_reference()) {
            if let Some(Object::Dictionary(cat)) = doc.objects.get_mut(&catalog_id) {
                cat.remove(b"Metadata");
                cat.remove(b"PieceInfo");
            }
        }
        let page_ids: Vec<ObjectId> = doc.page_iter().collect();
        for page_id in page_ids {
            if let Some(Object::Dictionary(page_dict)) = doc.objects.get_mut(&page_id) {
                page_dict.remove(b"Thumb");
                page_dict.remove(b"PieceInfo");
                page_dict.remove(b"Metadata");
            }
        }
    }

    doc.prune_objects();
    doc.delete_zero_length_streams();
    doc.renumber_objects();
    doc.compress();

    let mut out = Vec::with_capacity(bytes.len());
    doc.save_to(&mut out)
        .map_err(|e| format!("Failed to serialize compressed PDF: {e}"))?;

    let best = if out.len() < bytes.len() { out } else { bytes };
    Ok(CompressResponse {
        bytes: best,
        images_processed,
        duplicates_removed,
    })
}

// ============================================================================
// Phase 21 Native OS Local Disk Folder Sync for Ledger Studio
// Plain CSV + schema.json + docs/ PDFs + atomic .bak snapshots
// ============================================================================
#[derive(Deserialize)]
struct LedgerSyncFileInput {
    rel_path: String,
    bytes: Vec<u8>,
}

#[derive(Serialize)]
struct LedgerSyncWriteResponse {
    folder_path: String,
    written_files: usize,
    backup_count: usize,
}

#[derive(Serialize)]
struct LedgerSyncReadFile {
    rel_path: String,
    bytes: Vec<u8>,
}

#[derive(Serialize)]
struct LedgerSyncReadResponse {
    folder_path: String,
    files: Vec<LedgerSyncReadFile>,
}

fn sanitize_safe_rel_path(rel: &str) -> Result<PathBuf, String> {
    let mut out = PathBuf::new();
    for comp in std::path::Path::new(rel).components() {
        match comp {
            std::path::Component::Normal(seg) => out.push(seg),
            std::path::Component::CurDir => {}
            _ => return Err(format!("Unsafe relative path rejected: {rel}")),
        }
    }
    if out.as_os_str().is_empty() {
        return Err("Empty relative file path".to_string());
    }
    Ok(out)
}

#[tauri::command]
fn get_default_ledger_sync_dir(
    app: tauri::AppHandle,
    workspace_slug: String,
) -> Result<String, String> {
    let clean_slug: String = workspace_slug
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let folder_name = if clean_slug.is_empty() {
        "default_ledger".to_string()
    } else {
        clean_slug
    };

    let base_dir = app
        .path()
        .document_dir()
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| format!("Failed to resolve local documents directory: {e}"))?;

    let target = base_dir.join("pullMyDesk-Ledger").join(folder_name);
    if !target.exists() {
        fs::create_dir_all(&target)
            .map_err(|e| format!("Failed to create ledger sync folder: {e}"))?;
    }
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
fn write_ledger_folder_sync(
    dir_path: String,
    files: Vec<LedgerSyncFileInput>,
) -> Result<LedgerSyncWriteResponse, String> {
    let root = PathBuf::from(&dir_path);
    if !root.exists() {
        fs::create_dir_all(&root)
            .map_err(|e| format!("Failed to create target sync directory: {e}"))?;
    }

    let mut written_files = 0usize;
    let mut backup_count = 0usize;

    for f in files {
        let safe_rel = sanitize_safe_rel_path(&f.rel_path)?;
        let full = root.join(&safe_rel);
        if let Some(parent) = full.parent() {
            if !parent.exists() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("Failed to create subfolder: {e}"))?;
            }
        }

        // Create atomic .bak backup for key CSV/JSON files before overwriting
        let is_core_data = matches!(
            safe_rel.to_string_lossy().as_ref(),
            "entities.csv" | "ledger.csv" | "schema.json"
        );
        if is_core_data && full.is_file() {
            let mut bak = full.clone();
            let bak_name = format!(
                "{}.bak",
                full.file_name().and_then(|s| s.to_str()).unwrap_or("backup")
            );
            bak.set_file_name(bak_name);
            let _ = fs::copy(&full, &bak);
            backup_count += 1;
        }

        fs::write(&full, &f.bytes)
            .map_err(|e| format!("Failed to write {}: {e}", safe_rel.display()))?;
        written_files += 1;
    }

    Ok(LedgerSyncWriteResponse {
        folder_path: root.to_string_lossy().to_string(),
        written_files,
        backup_count,
    })
}

#[tauri::command]
fn read_ledger_folder_sync(dir_path: String) -> Result<LedgerSyncReadResponse, String> {
    let root = PathBuf::from(&dir_path);
    if !root.is_dir() {
        return Err(format!("Ledger sync folder not found: {dir_path}"));
    }

    let mut out_files = Vec::new();
    for core_name in ["schema.json", "entities.csv", "ledger.csv"] {
        let p = root.join(core_name);
        if p.is_file() {
            if let Ok(bytes) = fs::read(&p) {
                out_files.push(LedgerSyncReadFile {
                    rel_path: core_name.to_string(),
                    bytes,
                });
            }
        }
    }

    let docs_dir = root.join("docs");
    if docs_dir.is_dir() {
        if let Ok(entries) = fs::read_dir(&docs_dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() {
                    if let Some(fname) = p.file_name().and_then(|s| s.to_str()) {
                        if fname.to_ascii_lowercase().ends_with(".pdf") {
                            if let Ok(bytes) = fs::read(&p) {
                                out_files.push(LedgerSyncReadFile {
                                    rel_path: format!("docs/{fname}"),
                                    bytes,
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(LedgerSyncReadResponse {
        folder_path: root.to_string_lossy().to_string(),
        files: out_files,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_file = std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .find(|p| p.is_file());

    tauri::Builder::default()
        .manage(StartupFileState(Mutex::new(initial_file)))
        .invoke_handler(tauri::generate_handler![
            load_signature_vault,
            save_signature_vault,
            compress_pdf_bytes,
            consume_startup_open_file,
            get_default_ledger_sync_dir,
            write_ledger_folder_sync,
            read_ledger_folder_sync
        ])
        .run(tauri::generate_context!())
        .expect("error while running pullMyDesk");
}
