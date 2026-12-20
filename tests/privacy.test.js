const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const C = require("../web/core.js");
const { parsePermissions, auditPermissions, REQUIRED } = require("../scripts/audit_android_permissions.js");

test("source manifest disables automatic backup and explicitly removes exact alarm privileges", () => {
  const manifest = fs.readFileSync(path.join(__dirname, "../android/app/src/main/AndroidManifest.xml"), "utf8");
  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(manifest, /android:fullBackupContent="@xml\/sarmalix_backup_rules"/);
  assert.match(manifest, /android:dataExtractionRules="@xml\/sarmalix_data_extraction"/);
  for (const perm of ["SCHEDULE_EXACT_ALARM", "USE_EXACT_ALARM"]) assert.match(manifest, new RegExp(perm + '" tools:node="remove"'));
  const actual = [...manifest.matchAll(/<uses-permission\s+android:name="([^"]+)"([^>]*?)\/>/g)]
    .filter(m => !m[2].includes('tools:node="remove"')).map(m => m[1]);
  auditPermissions(actual);
  for (const [filename, repetitions] of [["sarmalix_backup_rules.xml", 1], ["sarmalix_data_extraction.xml", 2]]) {
    const xml = fs.readFileSync(path.join(__dirname, "../resources/android/xml", filename), "utf8");
    for (const domain of ["root", "file", "database", "sharedpref", "external", "device_root", "device_file", "device_database", "device_sharedpref"]) {
      assert.equal([...xml.matchAll(new RegExp('domain="' + domain + '" path="\\."', 'g'))].length, repetitions, domain);
    }
  }
});

test("APK permission auditor rejects unrelated and special permissions", () => {
  const output = REQUIRED.map(p => "uses-permission: name='" + p + "'").join("\n");
  assert.doesNotThrow(() => auditPermissions(parsePermissions(output)));
  for (const p of ["READ_CONTACTS", "READ_SMS", "ACCESS_FINE_LOCATION", "SCHEDULE_EXACT_ALARM", "READ_MEDIA_IMAGES", "READ_PHONE_STATE"]) {
    assert.throws(() => auditPermissions(parsePermissions(output + "\nuses-permission-sdk-23: name='android.permission." + p + "'")), /Unexpected/);
  }
  assert.throws(() => parsePermissions("empty"), /Could not read/);
  assert.throws(() => auditPermissions([]), /missing/);
});

test("portable backups exclude endpoints, credentials, identity, consent and unknown fields", () => {
  const original = { ...C.defaultState(), workerUrl: "https://untrusted.example", appToken: "private", geminiKey: "key", deviceId: "id",
    aiConsent: true, aiHistory: [{ text: "private" }], quota: { remaining: 3 }, reminder: "10:00", injected: "value",
    cards: [C.newCard("hello", "merhaba")], xp: 100 };
  const backup = C.backupData(original);
  for (const field of ["workerUrl", "appToken", "geminiKey", "deviceId"]) assert.equal(backup[field], "");
  assert.equal(backup.aiConsent, false);
  assert.deepEqual(backup.aiHistory, []);
  assert.deepEqual(backup.cards, original.cards);
  assert.equal(backup.xp, 100);
  for (const field of ["quota", "reminder", "injected"]) assert.equal(Object.hasOwn(backup, field), false);
  assert.equal(original.workerUrl, "https://untrusted.example");
});

function bridge(permissions = "granted") {
  const calls = [];
  const L = {
    checkPermissions: async () => ({ display: permissions }),
    requestPermissions: async () => { calls.push("permission"); return { display: permissions }; },
    schedule: async (req) => { calls.push(req); },
    cancel: async () => { calls.push("cancel"); }
  };
  const window = { Capacitor: { isNativePlatform: () => true, Plugins: { LocalNotifications: L } } };
  const context = { window, console, Date, navigator: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../web/native-bridge.js"), "utf8"), context);
  return { N: window.SarmalixNative, calls };
}

test("native notifications are inexact and only request display permission when needed", async () => {
  const { N, calls } = bridge();
  assert.equal(await N.schedule(1, "focus", "done", new Date()), true);
  assert.equal(await N.scheduleDaily(20, 0, "daily", "study"), true);
  const schedules = calls.filter(x => typeof x === "object");
  assert.equal(schedules.length, 2);
  for (const request of schedules) assert.equal(request.notifications[0].isExactNotification, false);
  assert.equal(calls.includes("permission"), false);
  const denied = bridge("denied");
  assert.equal(await denied.N.schedule(1, "focus", "done", new Date()), false);
  assert.deepEqual(denied.calls, ["permission"]);
});

test("cancel while notification permission is pending prevents alarm resurrection", async () => {
  let resolvePermission;
  const pending = new Promise(resolve => { resolvePermission = resolve; });
  const scheduled = [];
  const L = { checkPermissions: () => pending, requestPermissions: async () => ({ display: "granted" }),
    schedule: async req => scheduled.push(req), cancel: async () => {} };
  const window = { Capacitor: { isNativePlatform: () => true, Plugins: { LocalNotifications: L } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../web/native-bridge.js"), "utf8"), { window, console, Date, navigator: {} });
  const N = window.SarmalixNative;
  const schedule = N.schedule(4242, "focus", "done", new Date());
  await N.cancel(4242);
  resolvePermission({ display: "granted" });
  assert.equal(await schedule, false);
  assert.equal(scheduled.length, 0);
});
