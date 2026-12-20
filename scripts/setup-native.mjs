import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const target = (process.argv[2] || 'all').toLowerCase();
const root = process.cwd();

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyFile(src, dest) {
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  console.log(`Copied: ${path.relative(root, src)} -> ${path.relative(root, dest)}`);
}

function setupAndroid() {
  const androidDir = path.join(root, 'android');
  if (!fs.existsSync(androidDir)) {
    throw new Error('android/ directory not found. Run "npx cap add android" first.');
  }

  // 1. Copy Kotlin classes and remove default MainActivity.java stub
  const javaPkgDir = path.join(androidDir, 'app/src/main/java/com/youmuslim/app');
  ensureDir(javaPkgDir);

  const javaStub = path.join(javaPkgDir, 'MainActivity.java');
  if (fs.existsSync(javaStub)) {
    fs.unlinkSync(javaStub);
    console.log('Removed generated MainActivity.java stub');
  }

  const staleAdhanSvc = path.join(javaPkgDir, 'AdhanService.kt');
  if (fs.existsSync(staleAdhanSvc)) {
    fs.unlinkSync(staleAdhanSvc);
    console.log('Removed unused AdhanService.kt');
  }

  for (const ktFile of ['MainActivity.kt', 'BootReceiver.kt', 'YmNativePlugin.java']) {
    copyFile(
      path.join(root, 'src/native/android', ktFile),
      path.join(javaPkgDir, ktFile)
    );
  }

  // 2. Copy Adhan audio into res/raw/adhan.mp3
  copyFile(
    path.join(root, 'assets/adhan/adhan.mp3'),
    path.join(androidDir, 'app/src/main/res/raw/adhan.mp3')
  );

  // 3. Install custom Emerald & Gold YouMuslim launcher icons, adaptive XML, notification icon & splash
  const resDir = path.join(androidDir, 'app/src/main/res');
  const densities = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];

  // Remove any conflicting Capacitor default vector drawables or .webp launcher icons
  const staleDrawables = [
    path.join(resDir, 'drawable/ic_launcher_background.xml'),
    path.join(resDir, 'drawable/ic_launcher_foreground.xml'),
    path.join(resDir, 'drawable-v24/ic_launcher_foreground.xml'),
    path.join(resDir, 'drawable-v24/ic_launcher_background.xml'),
  ];
  for (const stale of staleDrawables) {
    if (fs.existsSync(stale)) {
      fs.unlinkSync(stale);
      console.log(`Removed conflicting default icon resource: ${path.relative(root, stale)}`);
    }
  }

  for (const d of densities) {
    const srcMip = path.join(root, 'assets/icons/android', `mipmap-${d}`);
    const dstMip = path.join(resDir, `mipmap-${d}`);
    ensureDir(dstMip);
    // Delete any .webp launcher icons so AAPT2 never picks or collides with Capacitor defaults
    for (const w of ['ic_launcher.webp', 'ic_launcher_round.webp', 'ic_launcher_foreground.webp']) {
      const wp = path.join(dstMip, w);
      if (fs.existsSync(wp)) fs.unlinkSync(wp);
    }
    if (fs.existsSync(srcMip)) {
      for (const f of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
        const s = path.join(srcMip, f);
        if (fs.existsSync(s)) copyFile(s, path.join(dstMip, f));
      }
    }
    // Monochrome status-bar notification icon (ic_stat_youmuslim.png)
    const srcNotif = path.join(root, 'assets/icons/android', `drawable-${d}`, 'ic_stat_youmuslim.png');
    if (fs.existsSync(srcNotif)) {
      copyFile(srcNotif, path.join(resDir, `drawable-${d}`, 'ic_stat_youmuslim.png'));
    }
  }

  // Write adaptive icon XML (Android 8+ / API 26+) explicitly referencing our PNG foreground & emerald background
  const adaptiveXml =
    '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n' +
    '    <background android:drawable="@color/ic_launcher_background" />\n' +
    '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n' +
    '</adaptive-icon>\n';
  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  ensureDir(anydpiDir);
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');

  // Ensure ic_launcher_background color is #0A3B2E without duplicate color conflicts
  const colorsXmlPath = path.join(resDir, 'values/colors.xml');
  if (fs.existsSync(colorsXmlPath)) {
    let colorsXml = fs.readFileSync(colorsXmlPath, 'utf8');
    if (colorsXml.includes('name="ic_launcher_background"')) {
      colorsXml = colorsXml.replace(/<color\s+name="ic_launcher_background">[^<]*<\/color>\s*/g, '');
      fs.writeFileSync(colorsXmlPath, colorsXml, 'utf8');
    }
  }
  const bgColorXml = path.join(resDir, 'values/ic_launcher_background.xml');
  ensureDir(path.dirname(bgColorXml));
  fs.writeFileSync(
    bgColorXml,
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0A3B2E</color>\n</resources>\n',
    'utf8'
  );

  // Replace Capacitor default blue splash.png everywhere in res/drawable* with YouMuslim emerald splash
  const splashSrc = path.join(root, 'assets/icons/android/splash.png');
  if (fs.existsSync(splashSrc) && fs.existsSync(resDir)) {
    for (const entry of fs.readdirSync(resDir)) {
      if (entry === 'drawable' || entry.startsWith('drawable-')) {
        const sp = path.join(resDir, entry, 'splash.png');
        if (fs.existsSync(sp)) copyFile(splashSrc, sp);
      }
    }
  }
  console.log('Installed custom YouMuslim Android launcher icons, adaptive XML, notification icon & splash.');

  // 4. Merge AndroidManifest.additions.xml into AndroidManifest.xml
  const manifestPath = path.join(androidDir, 'app/src/main/AndroidManifest.xml');
  const additionsPath = path.join(root, 'src/native/android/AndroidManifest.additions.xml');

  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const additions = fs.readFileSync(additionsPath, 'utf8');

  const permMatches = additions.match(/<uses-permission\b[^>]*\/>/g) || [];
  const missingPerms = permMatches.filter((tag) => {
    const nameMatch = tag.match(/android:name="([^"]+)"/);
    return nameMatch ? !manifest.includes(nameMatch[1]) : false;
  });

  const featMatches = additions.match(/<uses-feature\b[^>]*\/>/g) || [];
  const missingFeats = featMatches.filter((tag) => {
    const nameMatch = tag.match(/android:name="([^"]+)"/);
    return nameMatch ? !manifest.includes(nameMatch[1]) : false;
  });

  const allManifestTags = [...missingPerms, ...missingFeats];
  if (allManifestTags.length > 0) {
    manifest = manifest.replace(
      /<application\b/,
      `    ${allManifestTags.join('\n    ')}\n\n    <application`
    );
    console.log(`Added ${allManifestTags.length} permission/feature tag(s) to AndroidManifest.xml`);
  }

  // Package visibility for the text-to-speech engine
  const ttsIntent = additions.match(/<queries>\s*(<intent>[\s\S]*?TTS_SERVICE[\s\S]*?<\/intent>)\s*<\/queries>/);
  if (ttsIntent && !manifest.includes('android.intent.action.TTS_SERVICE')) {
    manifest = manifest.includes('<queries>')
      ? manifest.replace('<queries>', `<queries>\n        ${ttsIntent[1]}`)
      : manifest.replace(/<application\b/, `<queries>\n        ${ttsIntent[1]}\n    </queries>\n\n    <application`);
    console.log('Added text-to-speech query to AndroidManifest.xml');
  }

  // Ensure xmlns:tools is declared so manifest merger guards work cleanly
  if (!manifest.includes('xmlns:tools=')) {
    manifest = manifest.replace(
      /<manifest\b([^>]*)>/,
      '<manifest$1 xmlns:tools="http://schemas.android.com/tools">'
    );
  }

  // Strip any leftover FOREGROUND_SERVICE, USE_EXACT_ALARM, or AdhanService from previous builds
  manifest = manifest.replace(/\s*<uses-permission[^>]*FOREGROUND_SERVICE[^>]*\/>/g, '');
  manifest = manifest.replace(/\s*<uses-permission[^>]*USE_EXACT_ALARM[^>]*\/>/g, '');
  manifest = manifest.replace(/\s*<service[^>]*AdhanService[\s\S]*?(?:\/>|<\/service>)/g, '');

  // Block any third-party library from merging restricted Play Console permissions
  const blockedGuards = [
    '<uses-permission android:name="android.permission.USE_EXACT_ALARM" tools:node="remove" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" tools:node="remove" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" tools:node="remove" />',
  ];
  manifest = manifest.replace(
    /<application\b/,
    `    ${blockedGuards.join('\n    ')}\n\n    <application`
  );

  const appBlockMatch = additions.match(/<application[^>]*>([\s\S]*?)<\/application>/);
  if (appBlockMatch) {
    const appAdditions = appBlockMatch[1];
    const blocks = [];

    const receiverMatch = appAdditions.match(/<receiver\b[\s\S]*?<\/receiver>/);
    if (receiverMatch && !manifest.includes('android:name=".BootReceiver"')) {
      blocks.push(receiverMatch[0].trim());
    }

    if (blocks.length > 0) {
      manifest = manifest.replace(
        /<\/application>/,
        `\n        ${blocks.join('\n\n        ')}\n    </application>`
      );
      console.log(`Added ${blocks.length} component(s) to AndroidManifest.xml`);
    }
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');

  // 5. Set Android release versionCode to 5 (versionName "1.0.4") so Play Console accepts the clean v10 bundle
  const appGradlePath = path.join(androidDir, 'app/build.gradle');
  if (fs.existsSync(appGradlePath)) {
    let gradle = fs.readFileSync(appGradlePath, 'utf8');
    const vcMatch = gradle.match(/\bversionCode\s+(\d+)/);
    if (vcMatch && Number(vcMatch[1]) < 5) {
      gradle = gradle.replace(/\bversionCode\s+\d+/, 'versionCode 5');
      gradle = gradle.replace(/\bversionName\s+"[^"]*"/, 'versionName "1.0.4"');
      fs.writeFileSync(appGradlePath, gradle, 'utf8');
      console.log('Updated android/app/build.gradle to versionCode 5 (versionName "1.0.4").');
    }
  }

  console.log('Android native setup complete (Google Play compliant — zero foreground service or USE_EXACT_ALARM permissions).');
}

function setupIos() {
  const iosAppDir = path.join(root, 'ios/App/App');
  if (!fs.existsSync(iosAppDir)) {
    throw new Error('ios/App/App directory not found. Run "npx cap add ios" first.');
  }

  // 1. Copy Swift observer and 15s Adhan CAF sound
  copyFile(
    path.join(root, 'src/native/ios/AdhanVolumeObserver.swift'),
    path.join(iosAppDir, 'AdhanVolumeObserver.swift')
  );
  const iosCafDest = path.join(iosAppDir, 'adhan.caf');
  const trimmedMp3Src = path.join(root, 'assets/adhan/adhan.mp3');
  let generatedCaf = false;
  if (process.platform === 'darwin' && fs.existsSync(trimmedMp3Src)) {
    try {
      ensureDir(path.dirname(iosCafDest));
      execFileSync('afconvert', ['-f', 'caff', '-d', 'LEI16@22050', '-c', '1', trimmedMp3Src, iosCafDest], {
        stdio: 'pipe',
      });
      if (fs.existsSync(iosCafDest) && fs.statSync(iosCafDest).size > 100000) {
        generatedCaf = true;
        console.log('Generated 15s iOS adhan.caf from trimmed assets/adhan/adhan.mp3 via afconvert.');
      }
    } catch (_err) {
      generatedCaf = false;
    }
  }
  if (!generatedCaf) {
    copyFile(
      path.join(root, 'assets/adhan/adhan.caf'),
      iosCafDest
    );
  }

  // 2. Install custom You Muslim iOS AppIcon
  const iosIconSrc = path.join(root, 'assets/icons/ios/AppIcon-512@2x.png');
  const iosIconDir = path.join(iosAppDir, 'Assets.xcassets/AppIcon.appiconset');
  if (fs.existsSync(iosIconSrc) && fs.existsSync(iosIconDir)) {
    copyFile(iosIconSrc, path.join(iosIconDir, 'AppIcon-512@2x.png'));
  }

  // 3. Merge Info.plist.additions.plist into ios/App/App/Info.plist
  const plistPath = path.join(iosAppDir, 'Info.plist');
  const additionsPath = path.join(root, 'src/native/ios/Info.plist.additions.plist');

  let plist = fs.readFileSync(plistPath, 'utf8');
  const additions = fs.readFileSync(additionsPath, 'utf8');

  const dictMatch = additions.match(/<dict>([\s\S]*?)<\/dict>/);
  if (dictMatch) {
    const entryRegex = /<key>([^<]+)<\/key>\s*(<string>[\s\S]*?<\/string>|<array>[\s\S]*?<\/array>)/g;
    const toInsert = [];
    let match;
    while ((match = entryRegex.exec(dictMatch[1])) !== null) {
      const keyName = match[1];
      const fullEntry = `\t<key>${keyName}</key>\n\t${match[2].trim()}`;
      if (!plist.includes(`<key>${keyName}</key>`)) {
        toInsert.push(fullEntry);
      }
    }
    if (toInsert.length > 0) {
      const lastDictClose = plist.lastIndexOf('</dict>');
      if (lastDictClose !== -1) {
        plist =
          plist.slice(0, lastDictClose) +
          toInsert.join('\n') +
          '\n' +
          plist.slice(lastDictClose);
        fs.writeFileSync(plistPath, plist, 'utf8');
        console.log(`Added ${toInsert.length} key(s) to Info.plist`);
      }
    }
  }

  // 4. Register files in project.pbxproj if not using Xcode synchronized root groups
  const pbxPath = path.join(root, 'ios/App/App.xcodeproj/project.pbxproj');
  if (fs.existsSync(pbxPath)) {
    let pbx = fs.readFileSync(pbxPath, 'utf8');
    if (pbx.includes('PBXFileSystemSynchronizedRootGroup')) {
      console.log('Xcode project uses synchronized folders; Swift & CAF files are auto-included.');
    } else {
      let modified = false;

      if (!pbx.includes('adhan.caf')) {
        const fileRefId = 'YM260001ADHANCAF00000001';
        const buildFileId = 'YM260002ADHANCAF00000002';

        pbx = pbx.replace(
          '/* Begin PBXBuildFile section */',
          `/* Begin PBXBuildFile section */\n\t\t${buildFileId} /* adhan.caf in Resources */ = {isa = PBXBuildFile; fileRef = ${fileRefId} /* adhan.caf */; };`
        );
        pbx = pbx.replace(
          '/* Begin PBXFileReference section */',
          `/* Begin PBXFileReference section */\n\t\t${fileRefId} /* adhan.caf */ = {isa = PBXFileReference; lastKnownFileType = audio; path = adhan.caf; sourceTree = "<group>"; };`
        );
        pbx = pbx.replace(
          /(\/\* App \*\/ = \{\s*isa = PBXGroup;\s*children = \()/,
          `$1\n\t\t\t\t${fileRefId} /* adhan.caf */,`
        );
        pbx = pbx.replace(
          /(\/\* Resources \*\/ = \{\s*isa = PBXResourcesBuildPhase;[\s\S]*?files = \()/,
          `$1\n\t\t\t\t${buildFileId} /* adhan.caf in Resources */,`
        );
        modified = true;
        console.log('Registered adhan.caf in project.pbxproj');
      }

      if (!pbx.includes('AdhanVolumeObserver.swift')) {
        const fileRefId = 'YM260003ADHANVOL00000003';
        const buildFileId = 'YM260004ADHANVOL00000004';

        pbx = pbx.replace(
          '/* Begin PBXBuildFile section */',
          `/* Begin PBXBuildFile section */\n\t\t${buildFileId} /* AdhanVolumeObserver.swift in Sources */ = {isa = PBXBuildFile; fileRef = ${fileRefId} /* AdhanVolumeObserver.swift */; };`
        );
        pbx = pbx.replace(
          '/* Begin PBXFileReference section */',
          `/* Begin PBXFileReference section */\n\t\t${fileRefId} /* AdhanVolumeObserver.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = AdhanVolumeObserver.swift; sourceTree = "<group>"; };`
        );
        pbx = pbx.replace(
          /(\/\* App \*\/ = \{\s*isa = PBXGroup;\s*children = \()/,
          `$1\n\t\t\t\t${fileRefId} /* AdhanVolumeObserver.swift */,`
        );
        pbx = pbx.replace(
          /(\/\* Sources \*\/ = \{\s*isa = PBXSourcesBuildPhase;[\s\S]*?files = \()/,
          `$1\n\t\t\t\t${buildFileId} /* AdhanVolumeObserver.swift in Sources */,`
        );
        modified = true;
        console.log('Registered AdhanVolumeObserver.swift in project.pbxproj');
      }

      if (modified) {
        fs.writeFileSync(pbxPath, pbx, 'utf8');
      }
    }
  }

  console.log('iOS native setup complete.');
}

if (target === 'android' || target === 'all') {
  setupAndroid();
}
if (target === 'ios' || target === 'all') {
  setupIos();
}
