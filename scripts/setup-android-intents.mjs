import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

/* ============================================================================
 * pullMyDesk — Android Tauri v2 Prerequisite Checker & Manifest Patcher
 * Run with `--check` to audit SDK/NDK/JDK/Rust targets, or run after
 * `npm.cmd run tauri:android:init` to inject PDF Open-With, Share Target & Camera intents.
 * ========================================================================== */

const checkOnly = process.argv.includes('--check');

function checkEnvAndTargets() {
  const missing = [];
  if (!process.env.JAVA_HOME) missing.push('JAVA_HOME (JDK 17 from Android Studio JBR or Temurin)');
  if (!process.env.ANDROID_HOME) missing.push('ANDROID_HOME (Android SDK folder, e.g. %LOCALAPPDATA%\\Android\\Sdk)');
  if (!process.env.NDK_HOME) missing.push('NDK_HOME (Android NDK inside %ANDROID_HOME%\\ndk\\<version>)');

  let installedTargets = [];
  try {
    installedTargets = execSync('rustup target list --installed', { encoding: 'utf8' })
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    // ignore if rustup unavailable
  }

  const requiredTargets = [
    'aarch64-linux-android',
    'armv7-linux-androideabi',
    'x86_64-linux-android',
  ];
  const missingTargets = requiredTargets.filter((t) => !installedTargets.includes(t));

  console.log('=== pullMyDesk Android Packaging Audit ===');
  console.log(`JAVA_HOME:    ${process.env.JAVA_HOME || '(not set)'}`);
  console.log(`ANDROID_HOME: ${process.env.ANDROID_HOME || '(not set)'}`);
  console.log(`NDK_HOME:     ${process.env.NDK_HOME || '(not set)'}`);
  console.log(
    `Rust Android targets installed: ${
      requiredTargets.filter((t) => installedTargets.includes(t)).join(', ') || '(none)'
    }`
  );

  if (missing.length > 0 || missingTargets.length > 0) {
    console.log('\nAction required before running `npm.cmd run tauri:android:init`:');
    for (const m of missing) console.log(`  - Set ${m}`);
    if (missingTargets.length > 0) {
      console.log(`  - Run: rustup target add ${missingTargets.join(' ')}`);
    }
    return false;
  }
  console.log('\nAll Android SDK / NDK / JDK / Rust prerequisites are ready!');
  return true;
}

const CAMERA_PERMS = `
    <!-- pullMyDesk: Camera for Smartphone Document Scanner -->
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />`;

const INTENT_FILTERS = `
            <!-- pullMyDesk: Open With PDF & pullMyDesk Files -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" android:mimeType="application/pdf" />
                <data android:scheme="file" android:mimeType="application/pdf" />
            </intent-filter>

            <!-- pullMyDesk: Share Single PDF or Photo to Scanner / Editor -->
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/pdf" />
                <data android:mimeType="image/*" />
            </intent-filter>

            <!-- pullMyDesk: Share Multiple PDFs or Photos to Merge / Scan -->
            <intent-filter>
                <action android:name="android.intent.action.SEND_MULTIPLE" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/pdf" />
                <data android:mimeType="image/*" />
            </intent-filter>`;

function patchAndroidManifest() {
  const manifestPath = path.resolve(
    process.cwd(),
    'src-tauri/gen/android/app/src/main/AndroidManifest.xml'
  );
  if (!fs.existsSync(manifestPath)) {
    console.log(
      `\nAndroid project not initialized yet (${manifestPath} does not exist).` +
        '\nRun `npm.cmd run tauri:android:init` first, then run `npm.cmd run tauri:android:intents`.'
    );
    return;
  }

  let xml = fs.readFileSync(manifestPath, 'utf8');
  let changed = false;

  if (!xml.includes('android.permission.CAMERA')) {
    xml = xml.replace(/<application\b/, `${CAMERA_PERMS}\n\n    <application`);
    changed = true;
  }
  if (!xml.includes('pullMyDesk: Open With PDF')) {
    xml = xml.replace(/<\/activity>/, `${INTENT_FILTERS}\n        </activity>`);
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(manifestPath, xml, 'utf8');
    console.log(`Patched ${manifestPath} with PDF VIEW, SEND, SEND_MULTIPLE & CAMERA intents!`);
  } else {
    console.log(`${manifestPath} already has pullMyDesk intents configured.`);
  }
}

const ok = checkEnvAndTargets();
if (!checkOnly) {
  patchAndroidManifest();
} else if (!ok) {
  process.exitCode = 0; // Diagnostic audit mode
}
