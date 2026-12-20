"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const config = require("../release/android.json");
const pkg = require("../package.json");

function versionCode(value = process.env.ANDROID_VERSION_CODE) {
  if (value === undefined || value === "") return config.versionCode;
  if (!/^[1-9][0-9]{0,9}$/.test(value) || Number(value) < config.versionCode || Number(value) > 2100000000) {
    throw new Error("ANDROID_VERSION_CODE must be an integer between " + config.versionCode + " and 2100000000");
  }
  return Number(value);
}
function updateVersion(source, code, name) {
  if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:[-.][A-Za-z0-9.-]+)?$/.test(name)) throw new Error("Invalid versionName");
  for (const [pattern, replacement] of [
    [/^([ \t]*)versionCode\s+\d+\s*$/gm, "$1versionCode " + code],
    [/^([ \t]*)versionName\s+["'][^"']*["']\s*$/gm, '$1versionName "' + name + '"']
  ]) {
    if ([...source.matchAll(pattern)].length !== 1) throw new Error("Unexpected Gradle version declaration");
    source = source.replace(pattern, replacement);
  }
  return source;
}
function prepare() {
  const code = versionCode();
  const android = path.join(root, "android");
  const manifest = "app/src/main/AndroidManifest.xml";
  const cap = (...args) => execFileSync(process.execPath, [path.join(root, "node_modules/@capacitor/cli/bin/capacitor"), ...args], {cwd: root, stdio: "inherit"});
  if (!fs.existsSync(path.join(android, "gradlew"))) {
    // Preserve the repository's custom manifest and any local files, even if generation fails.
    const backup = fs.mkdtempSync(path.join(root, ".sarmalix-android-"));
    const original = path.join(backup, "original");
    fs.renameSync(android, original);
    try {
      cap("add", "android");
      fs.copyFileSync(path.join(original, manifest), path.join(android, manifest));
    } catch (err) {
      if (fs.existsSync(android)) fs.renameSync(android, path.join(backup, "failed"));
      fs.renameSync(original, android);
      throw err;
    }
    console.log("Original Android directory preserved:", original);
  }
  fs.cpSync(path.join(root, "resources/android"), path.join(android, "app/src/main/res"), {recursive: true});
  cap("sync", "android");
  const topLevelGradle = path.join(android, "build.gradle");
  const topLevel = fs.readFileSync(topLevelGradle, "utf8");
  fs.writeFileSync(topLevelGradle, topLevel.replace(/\bmavenCentral\(\)/g,
    "maven { url = uri('https://maven-central.storage-download.googleapis.com/maven2/') }"));
  const gradle = path.join(android, "app/build.gradle");
  fs.writeFileSync(gradle, updateVersion(fs.readFileSync(gradle, "utf8"), code, pkg.version));
  const variables = fs.readFileSync(path.join(android, "variables.gradle"), "utf8");
  for (const [key, expected] of Object.entries({minSdkVersion:config.minSdk, targetSdkVersion:config.targetSdk, compileSdkVersion:config.targetSdk})) {
    if (!new RegExp("^\\s*" + key + "\\s*=\\s*" + expected + "\\s*$", "m").test(variables)) throw new Error("Unexpected Android SDK: " + key);
  }
  if (process.platform !== "win32") fs.chmodSync(path.join(android, "gradlew"), 0o755);
  console.log("Android prepared:", pkg.version, "versionCode", code);
}
module.exports = {versionCode, updateVersion};
if (require.main === module) prepare();
