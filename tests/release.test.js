"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { versionCode, updateVersion } = require("../scripts/prepare_android");
const policy = require("../release/android.json");
const pkg = require("../package.json");
const lock = require("../package-lock.json");

test("dependency lock matches the package and locks Playwright", () => {
  assert.equal(lock.version, pkg.version);
  assert.deepEqual(lock.packages[""].dependencies, pkg.dependencies);
  assert.deepEqual(lock.packages[""].devDependencies, pkg.devDependencies);
  assert.equal(lock.packages["node_modules/playwright"].version, pkg.devDependencies.playwright);
});
test("both default and manual version codes use the same release floor", () => {
  assert.equal(versionCode(""), policy.versionCode);
  assert.equal(versionCode(String(policy.versionCode)), policy.versionCode);
  assert.equal(versionCode("2100000000"), 2100000000);
  for (const invalid of [String(policy.versionCode - 1), "-1", "3.5", "03", "3e2", "2100000001", "3;echo"]) {
    assert.throws(() => versionCode(invalid), /ANDROID_VERSION_CODE/);
  }
});
test("Gradle metadata update is idempotent and rejects unexpected declarations", () => {
  const gradle = 'defaultConfig {\n    versionCode 1\n    versionName "1.0"\n}\n';
  const updated = updateVersion(gradle, 3, pkg.version);
  assert.match(updated, /versionCode 3/);
  assert.ok(updated.includes('versionName "' + pkg.version + '"'));
  assert.equal(updateVersion(updated, 3, pkg.version), updated);
  assert.throws(() => updateVersion(gradle + gradle, 3, pkg.version));
  assert.throws(() => updateVersion(gradle, 3, '1"; bad'));
});

test("Android uses native safe-area handling without injecting CSS before the DOM exists", () => {
  const cfg = require("../capacitor.config.json");
  assert.equal(cfg.plugins.SystemBars.insetsHandling, "native");
  assert.equal(cfg.plugins.SystemBars.initialViewportFitValueHint, "cover");
});
