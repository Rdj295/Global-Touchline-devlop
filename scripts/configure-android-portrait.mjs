import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const androidDir = path.join(root, 'android');
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
const javaRoot = path.join(androidDir, 'app', 'src', 'main', 'java');

const REQUIRED_ORIENTATION = 'portrait';
const REQUIRED_CONFIG_CHANGES =
  'orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation';

function fail(message) {
  console.error(`[android-portrait] ERROR: ${message}`);
  process.exit(1);
}

function patchManifest(filePath) {
  if (!fs.existsSync(filePath)) {
    fail(`AndroidManifest.xml not found at ${filePath}`);
  }

  let xml = fs.readFileSync(filePath, 'utf8');
  const activityRegex = /<activity\b([^>]*?)>/g;
  let patchedMain = false;

  xml = xml.replace(activityRegex, (fullMatch, attrs) => {
    const isMain = attrs.includes('MainActivity');
    if (!isMain && attrs.includes('android:screenOrientation=')) {
      return fullMatch;
    }

    let nextAttrs = attrs;

    // 1. Force android:screenOrientation="portrait"
    if (/android:screenOrientation\s*=\s*"[^"]*"/.test(nextAttrs)) {
      nextAttrs = nextAttrs.replace(
        /android:screenOrientation\s*=\s*"[^"]*"/,
        `android:screenOrientation="${REQUIRED_ORIENTATION}"`,
      );
    } else {
      nextAttrs = `${nextAttrs}\n            android:screenOrientation="${REQUIRED_ORIENTATION}"`;
    }

    // 2. Preserve Activity state across configuration changes on MainActivity
    if (isMain) {
      if (/android:configChanges\s*=\s*"[^"]*"/.test(nextAttrs)) {
        nextAttrs = nextAttrs.replace(
          /android:configChanges\s*=\s*"[^"]*"/,
          `android:configChanges="${REQUIRED_CONFIG_CHANGES}"`,
        );
      } else {
        nextAttrs = `${nextAttrs}\n            android:configChanges="${REQUIRED_CONFIG_CHANGES}"`;
      }
      patchedMain = true;
    }

    return `<activity${nextAttrs}>`;
  });

  if (!patchedMain) {
    fail('Could not locate MainActivity <activity> declaration in AndroidManifest.xml');
  }

  fs.writeFileSync(filePath, xml, 'utf8');

  // Verify final output explicitly
  const check = fs.readFileSync(filePath, 'utf8');
  if (!check.includes(`android:screenOrientation="${REQUIRED_ORIENTATION}"`)) {
    fail('Verification failed: android:screenOrientation="portrait" missing after patch');
  }

  console.log(`[android-portrait] Patched ${path.relative(root, filePath)} (screenOrientation="portrait", configChanges preserved).`);
}

function findMainActivities(dir, found = []) {
  if (!fs.existsSync(dir)) return found;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findMainActivities(full, found);
    } else if (entry.name === 'MainActivity.java' || entry.name === 'MainActivity.kt') {
      found.push(full);
    }
  }
  return found;
}

function patchMainActivityJava(filePath) {
  let code = fs.readFileSync(filePath, 'utf8');

  if (!code.includes('import android.content.pm.ActivityInfo;')) {
    code = code.replace(
      /(package\s+[\w.]+;\s*)/,
      '$1\nimport android.content.pm.ActivityInfo;\n',
    );
  }

  if (!code.includes('import android.os.Bundle;')) {
    code = code.replace(
      /(package\s+[\w.]+;\s*)/,
      '$1\nimport android.os.Bundle;\n',
    );
  }

  code = code.replaceAll('SCREEN_ORIENTATION_LANDSCAPE', 'SCREEN_ORIENTATION_PORTRAIT');

  const javaOnCreateRegex = /((?:(?:public|protected|private)\s+)?void\s+onCreate\s*\(\s*Bundle\s+\w+\s*\)\s*\{)/;
  if (!code.includes('SCREEN_ORIENTATION_PORTRAIT') && javaOnCreateRegex.test(code)) {
    code = code.replace(
      javaOnCreateRegex,
      '$1\n        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);',
    );
  } else if (!code.includes('SCREEN_ORIENTATION_PORTRAIT')) {
    code = code.replace(
      /(public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{)/,
      `$1\n    @Override\n    protected void onCreate(Bundle savedInstanceState) {\n        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);\n        super.onCreate(savedInstanceState);\n    }\n`,
    );
  }

  fs.writeFileSync(filePath, code, 'utf8');
  console.log(`[android-portrait] Patched ${path.relative(root, filePath)} (SCREEN_ORIENTATION_PORTRAIT in onCreate).`);
}

function patchMainActivityKotlin(filePath) {
  let code = fs.readFileSync(filePath, 'utf8');

  if (!code.includes('import android.content.pm.ActivityInfo')) {
    code = code.replace(
      /(package\s+[\w.]+\s*)/,
      '$1\nimport android.content.pm.ActivityInfo\n',
    );
  }
  if (!code.includes('import android.os.Bundle')) {
    code = code.replace(
      /(package\s+[\w.]+\s*)/,
      '$1\nimport android.os.Bundle\n',
    );
  }

  code = code.replaceAll('SCREEN_ORIENTATION_LANDSCAPE', 'SCREEN_ORIENTATION_PORTRAIT');

  if (!code.includes('SCREEN_ORIENTATION_PORTRAIT')) {
    if (/override\s+fun\s+onCreate\s*\(\s*savedInstanceState\s*:\s*Bundle\?\s*\)\s*\{/.test(code)) {
      code = code.replace(
        /(override\s+fun\s+onCreate\s*\(\s*savedInstanceState\s*:\s*Bundle\?\s*\)\s*\{)/,
        '$1\n        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT',
      );
    } else {
      code = code.replace(
        /(class\s+MainActivity\s*:\s*BridgeActivity\(\)\s*\{)/,
        `$1\n    override fun onCreate(savedInstanceState: Bundle?) {\n        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT\n        super.onCreate(savedInstanceState)\n    }\n`,
      );
    }
  }

  fs.writeFileSync(filePath, code, 'utf8');
  console.log(`[android-portrait] Patched ${path.relative(root, filePath)} (SCREEN_ORIENTATION_PORTRAIT in onCreate).`);
}

if (!fs.existsSync(androidDir)) {
  fail('android/ directory does not exist yet. Run "npx cap add android" first (Node.js >= 24).');
}

patchManifest(manifestPath);

const activities = findMainActivities(javaRoot);
if (activities.length === 0) {
  fail(`No MainActivity.java or MainActivity.kt found under ${javaRoot}`);
}
for (const act of activities) {
  if (act.endsWith('.kt')) {
    patchMainActivityKotlin(act);
  } else {
    patchMainActivityJava(act);
  }
}

console.log('[android-portrait] Done — native Android portrait orientation configured and verified.');
