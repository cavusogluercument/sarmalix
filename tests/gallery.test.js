const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");

test("module galleries contain every linked PNG at the expected dimensions", () => {
  for (const [folder, count, width, height] of [
    ["mobile-preview", 27, 780, 1688],
    ["android-api36", 11, 1080, 2400],
    ["tablet-7", 10, 1200, 1920],
    ["tablet-10", 10, 1920, 1200],
  ]) {
    const dir = path.join(root, "store", "screenshots", folder);
    const markdown = fs.readFileSync(path.join(dir, "README.md"), "utf8");
    const images = [...markdown.matchAll(/<img src="([^"]+\.png)"/g)].map(m => m[1]);
    assert.equal(images.length, count, folder);
    assert.equal(new Set(images).size, count, folder);
    for (const name of images) {
      assert.equal(path.basename(name), name);
      const png = fs.readFileSync(path.join(dir, name));
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", name);
      assert.equal(png.readUInt32BE(16), width, name);
      assert.equal(png.readUInt32BE(20), height, name);
    }
    assert.equal(fs.readdirSync(dir).filter(f => f.endsWith(".png")).length, count);
  }
});

test("README image and module gallery links resolve inside the repository", () => {
  const markdown = fs.readFileSync(path.join(root, "README.md"), "utf8");
  const links = [...markdown.matchAll(/(?:src="|href="|\]\()(store\/screenshots\/[^")]+)(?:"|\))/g)].map(m => m[1]);
  assert.ok(links.length >= 20);
  for (const link of links) assert.ok(fs.existsSync(path.join(root, link)), link);
});
