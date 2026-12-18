#!/usr/bin/env node
/* uiautomator XML çözümleyici: emülatörde ekrandaki düğmeleri metne göre bulur.
 * CLI:
 *   node ui.js find   <xml> <metin> [--bottom] [--exact]   -> "x y" (dokunulacak merkez), bulunamazsa çıkış kodu 1
 *   node ui.js bounds <xml> <metin> [--exact]              -> "sol üst sağ alt"
 *   node ui.js text   <xml> <regex>                        -> regex'e uyan ilk metin
 *   node ui.js has    <xml> <metin>                        -> çıkış kodu 0/1
 */
"use strict";
const fs = require("fs");

function decode(s) {
  return s.replace(/&#10;/g, "\n").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function parseNodes(xml) {
  const nodes = [];
  const tags = xml.match(/<node\b[^>]*>/g) || [];
  for (const tag of tags) {
    const a = {};
    tag.replace(/([\w-]+)="([^"]*)"/g, (_, k, v) => { a[k] = decode(v); return ""; });
    const m = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/.exec(a.bounds || "");
    if (!m) continue;
    const [l, t, r, b] = m.slice(1).map(Number);
    nodes.push({
      text: a.text || "", desc: a["content-desc"] || "", cls: a.class || "", clickable: a.clickable === "true",
      l, t, r, b, cx: Math.round((l + r) / 2), cy: Math.round((t + b) / 2), area: Math.max(1, (r - l) * (b - t)),
    });
  }
  return nodes;
}

const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
const labels = (n) => [n.text, n.desc].map(norm).filter(Boolean);

function findNode(nodes, query, opts = {}) {
  const q = norm(query);
  const screenH = nodes.reduce((m, n) => Math.max(m, n.b), 0);
  let best = null, bestScore = -Infinity;
  for (const n of nodes) {
    if (n.r <= n.l || n.b <= n.t) continue;
    const ls = labels(n);
    // Emoji gibi önekleri tolere et: "⏱️ Odak" ~ "Odak"
    const stripped = ls.map((x) => x.replace(/^[^\p{L}\p{N}]+/u, "").trim());
    const exact = ls.some((x) => x === q) || stripped.some((x) => x === q);
    const contains = ls.some((x) => x.includes(q));
    if (!(exact || (!opts.exact && contains))) continue;
    if (opts.bottom && n.cy < screenH * 0.8) continue;
    let score = 0;
    if (exact) score += 100;
    if (n.clickable) score += 10;
    score -= Math.log(n.area); // daha özgül (küçük) öğe tercih edilir
    if (score > bestScore) { bestScore = score; best = n; }
  }
  return best;
}

function firstText(nodes, regex) {
  const re = new RegExp(regex);
  for (const n of nodes) for (const x of [n.text, n.desc]) if (x && re.test(x)) return x;
  return null;
}

module.exports = { parseNodes, findNode, firstText, decode };

if (require.main === module) {
  const [cmd, file, arg, ...rest] = process.argv.slice(2);
  let nodes;
  try { nodes = parseNodes(fs.readFileSync(file, "utf8")); } catch { process.exit(2); }
  const opts = { bottom: rest.includes("--bottom"), exact: rest.includes("--exact") };
  if (cmd === "find") {
    const n = findNode(nodes, arg, opts);
    if (!n) process.exit(1);
    console.log(`${n.cx} ${n.cy}`);
  } else if (cmd === "bounds") {
    const n = findNode(nodes, arg, opts);
    if (!n) process.exit(1);
    console.log(`${n.l} ${n.t} ${n.r} ${n.b}`);
  } else if (cmd === "has") {
    process.exit(findNode(nodes, arg, opts) ? 0 : 1);
  } else if (cmd === "text") {
    const t = firstText(nodes, arg);
    if (t === null) process.exit(1);
    console.log(t);
  } else {
    console.error("kullanım: ui.js find|bounds|has|text <xml> <arg> [--bottom] [--exact]");
    process.exit(2);
  }
}
