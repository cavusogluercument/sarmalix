/* Fail closed on unexpected permissions in the packaged Android manifest.
 * Usage: node scripts/audit_android_permissions.js /path/to/aapt2 /path/to/app.apk
 */
"use strict";
const { execFileSync } = require("node:child_process");

const REQUIRED = [
  "android.permission.INTERNET",
  "android.permission.RECORD_AUDIO",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.VIBRATE"
];
const ALLOWED = new Set([
  ...REQUIRED,
  // Local notification scheduling and restoring reminders after reboot.
  "android.permission.RECEIVE_BOOT_COMPLETED",
  "android.permission.WAKE_LOCK",
  // AndroidX's signature-protected internal receiver permission.
  "com.ercument.sarmalix.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"
]);

function parsePermissions(output) {
  const lines = String(output).split(/\r?\n/);
  const permissions = [];
  for (const line of lines) {
    const m = /^\s*uses-permission(?:-sdk-\d+)?:\s*(?:name=)?['"]?([A-Za-z0-9_.]+)['"]?\s*(?:.*)?$/.exec(line);
    if (m) permissions.push(m[1]);
    else if (/^\s*uses-permission(?:-sdk-\d+)?:/.test(line)) throw new Error("Unrecognized aapt2 permission output: " + line);
  }
  if (!permissions.length) throw new Error("Could not read APK permissions");
  return [...new Set(permissions)].sort();
}

function auditPermissions(permissions) {
  const extra = permissions.filter(p => !ALLOWED.has(p));
  const missing = REQUIRED.filter(p => !permissions.includes(p));
  if (extra.length || missing.length) {
    throw new Error("Permission audit failed. Unexpected: " + (extra.join(", ") || "none") + "; missing: " + (missing.join(", ") || "none"));
  }
}

module.exports = { parsePermissions, auditPermissions, REQUIRED, ALLOWED };

if (require.main === module) {
  try {
    const [, , aapt, apk] = process.argv;
    if (!aapt || !apk) throw new Error("Usage: node scripts/audit_android_permissions.js <aapt2> <apk>");
    const output = execFileSync(aapt, ["dump", "permissions", apk], { encoding: "utf8" });
    const permissions = parsePermissions(output);
    auditPermissions(permissions);
    console.log("Android permission audit passed:\n" + permissions.join("\n"));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
