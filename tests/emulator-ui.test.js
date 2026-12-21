const test = require("node:test");
const assert = require("node:assert/strict");
const { parseNodes, findNode, firstText, decode } = require("../scripts/emulator/ui.js");

const node = (text, b, extra = "") => `<node index="0" text="${text}" resource-id="" class="android.widget.Button" content-desc="" clickable="true" ${extra} bounds="${b}" />`;
const XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
${node("Sarmalix", "[120,90][400,160]")}
<node text="Dil Öğrenme Stüdyosu" class="android.widget.TextView" content-desc="" clickable="false" bounds="[40,300][1000,380]" />
${node("⏱️ Odak", "[0,2200][180,2340]")}
${node("Dil", "[180,2200][360,2340]")}
${node("Optik", "[360,2200][540,2340]")}
${node("Kartlar", "[540,2200][720,2340]")}
${node("AI Koç", "[720,2200][900,2340]")}
${node("Ba&#351;lat &amp; devam", "[100,1200][500,1300]")}
<node text="24:58" class="android.widget.TextView" content-desc="" clickable="false" bounds="[300,700][800,800]" />
</hierarchy>`;

test("parseNodes: reads bounds, unescapes (&amp;) and numbers", () => {
  const n = parseNodes(XML);
  assert.equal(n.length, 9);
  assert.deepEqual([n[0].l, n[0].t, n[0].r, n[0].b, n[0].cx, n[0].cy], [120, 90, 400, 160, 260, 125]);
  assert.ok(n.some((x) => x.text === "Başlat & devam"));
});

test("findNode: in the bottom nav 'Dil' finds the button, not the 'Dil Öğrenme…' heading", () => {
  const n = findNode(parseNodes(XML), "Dil", { bottom: true });
  assert.equal(n.text, "Dil");
  assert.deepEqual([n.cx, n.cy], [270, 2270]);
});

test("findNode: an emoji-prefixed button counts as an exact match; --exact returns only the match", () => {
  const nodes = parseNodes(XML);
  assert.equal(findNode(nodes, "Odak", { bottom: true, exact: true }).text, "⏱️ Odak");
  assert.equal(findNode(nodes, "Dil", { exact: true }).text, "Dil");
  assert.equal(findNode(nodes, "Yok böyle bir şey"), null);
});

test("findNode: --bottom filters out matches near the top", () => {
  assert.equal(findNode(parseNodes(XML), "Sarmalix", { bottom: true }), null);
  assert.ok(findNode(parseNodes(XML), "Sarmalix"));
});

test("firstText: finds the timer format", () => {
  assert.equal(firstText(parseNodes(XML), "^\\d\\d:\\d\\d$"), "24:58");
  assert.equal(firstText(parseNodes(XML), "^99:99$"), null);
});

test("corrupt/empty XML does not crash", () => {
  assert.deepEqual(parseNodes(""), []);
  assert.deepEqual(parseNodes("<hierarchy><node bounds=\"bozuk\" /></hierarchy>"), []);
});

test("safe tap rejects a settings button partly or entirely under floating navigation", () => {
  const xml = `<hierarchy>
${node("⏱️ Odak", "[0,2090][180,2230]")}
${node("🔒 Gizlilik Politikası", "[70,2040][470,2160]")}
</hierarchy>`;
  const nodes = parseNodes(xml);
  assert.ok(findNode(nodes, "Gizlilik Politikası", {exact: true}));
  assert.equal(findNode(nodes, "Gizlilik Politikası", {exact: true, maxY: 2058}), null);
  const scrolled = parseNodes(xml.replace("[70,2040][470,2160]", "[70,1800][470,1920]"));
  assert.equal(findNode(scrolled, "Gizlilik Politikası", {exact: true, maxY: 2058}).cy, 1860);
});

test("Android decimal and hex entities match privacy labels without losing emoji handling", () => {
  for (const label of ["&#128274; Gizlilik Politikas&#305;", "&#x1f512; Gizlilik Politikas&#x131;"]) {
    const actual = parseNodes(`<hierarchy>${node(label, "[50,200][500,310]")}</hierarchy>`);
    assert.equal(actual[0].text, "🔒 Gizlilik Politikası");
    assert.ok(findNode(actual, "Gizlilik Politikası", {exact: true}));
  }
  assert.equal(decode("&amp;#128274;"), "&#128274;");
  assert.equal(decode("&#x110000;"), "&#x110000;");
});
