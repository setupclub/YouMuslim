import fs from 'node:fs';
import path from 'node:path';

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

  for (const ktFile of ['MainActivity.kt', 'AdhanService.kt', 'BootReceiver.kt', 'YmNativePlugin.java']) {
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

  // 3. Install custom Emerald & Gold You Muslim launcher icons
  const densities = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
  for (const d of densities) {
    const srcDir = path.join(root, 'assets/icons/android', `mipmap-${d}`);
    const dstDir = path.join(androidDir, 'app/src/main/res', `mipmap-${d}`);
    if (fs.existsSync(srcDir)) {
      for (const f of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
        const s = path.join(srcDir, f);
        if (fs.existsSync(s)) copyFile(s, path.join(dstDir, f));
      }
    }
  }
  const bgColorXml = path.join(androidDir, 'app/src/main/res/values/ic_launcher_background.xml');
  ensureDir(path.dirname(bgColorXml));
  fs.writeFileSync(
    bgColorXml,
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0A3B2E</color>\n</resources>\n',
    'utf8'
  );
  console.log('Installed custom You Muslim Android launcher icons.');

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

  if (missingPerms.length > 0) {
    manifest = manifest.replace(
      /<application\b/,
      `    ${missingPerms.join('\n    ')}\n\n    <application`
    );
    console.log(`Added ${missingPerms.length} permission(s) to AndroidManifest.xml`);
  }

  // Package visibility for the text-to-speech engine
  const ttsIntent = additions.match(/<queries>\s*(<intent>[\s\S]*?TTS_SERVICE[\s\S]*?<\/intent>)\s*<\/queries>/);
  if (ttsIntent && !manifest.includes('android.intent.action.TTS_SERVICE')) {
    manifest = manifest.includes('<queries>')
      ? manifest.replace('<queries>', `<queries>\n        ${ttsIntent[1]}`)
      : manifest.replace(/<application\b/, `<queries>\n        ${ttsIntent[1]}\n    </queries>\n\n    <application`);
    console.log('Added text-to-speech query to AndroidManifest.xml');
  }

  const appBlockMatch = additions.match(/<application[^>]*>([\s\S]*?)<\/application>/);
  if (appBlockMatch) {
    const appAdditions = appBlockMatch[1];
    const blocks = [];

    const serviceMatch = appAdditions.match(/<service\b[\s\S]*?(?:\/>|<\/service>)/);
    if (serviceMatch && !manifest.includes('android:name=".AdhanService"')) {
      blocks.push(serviceMatch[0].trim());
    }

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
  console.log('Android native setup complete.');
}

function setupIos() {
  const iosAppDir = path.join(root, 'ios/App/App');
  if (!fs.existsSync(iosAppDir)) {
    throw new Error('ios/App/App directory not found. Run "npx cap add ios" first.');
  }

  // 1. Copy Swift observer and 20s Adhan CAF sound
  copyFile(
    path.join(root, 'src/native/ios/AdhanVolumeObserver.swift'),
    path.join(iosAppDir, 'AdhanVolumeObserver.swift')
  );
  copyFile(
    path.join(root, 'assets/adhan/adhan.caf'),
    path.join(iosAppDir, 'adhan.caf')
  );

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
