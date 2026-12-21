#!/usr/bin/env node
/* uiautomator XML parser: finds on-screen buttons by text on the emulator.
 * CLI:
 *   node ui.js find   <xml> <text> [--bottom] [--exact] [--max-y PX] -> "x y" (center to tap); exit code 1 if not found
 *   node ui.js bounds <xml> <text> [--exact]              -> "left top right bottom"
 *   node ui.js text   <xml> <regex>                       -> first text matching the regex
 *   node ui.js has    <xml> <text>                        -> exit code 0/1
 */
"use strict";
const fs = require("fs");

function decode(s) {
  // uiautomator may serialize non-ASCII labels and emoji as decimal or hex
  // character references. Decode one XML entity at a time, never twice.
  const named = { quot: '"', apos: "'", lt: "<", gt: ">", amp: "&" };
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|quot|apos|lt|gt|amp);/g, (raw, entity) => {
    if (entity[0] !== "#") return named[entity];
    const cp = entity[1] === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return raw;
    return String.fromCodePoint(cp);
  });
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
    // Tolerate prefixes such as emoji: "⏱️ Odak" ~ "Odak"
    const stripped = ls.map((x) => x.replace(/^[^\p{L}\p{N}]+/u, "").trim());
    const exact = ls.some((x) => x === q) || stripped.some((x) => x === q);
    const contains = ls.some((x) => x.includes(q));
    if (!(exact || (!opts.exact && contains))) continue;
    if (opts.bottom && n.cy < screenH * 0.8) continue;
    if (Number.isFinite(opts.maxY) && n.b > opts.maxY) continue;
    let score = 0;
    if (exact) score += 100;
    if (n.clickable) score += 10;
    score -= Math.log(n.area); // prefer the more specific (smaller) element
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
  const maxIndex = rest.indexOf("--max-y");
  const maxY = maxIndex >= 0 ? Number(rest[maxIndex + 1]) : undefined;
  if (maxIndex >= 0 && (!Number.isFinite(maxY) || maxY <= 0)) process.exit(2);
  const opts = { bottom: rest.includes("--bottom"), exact: rest.includes("--exact"), maxY };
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
  } else if (cmd === "texts") {
    for (const n of nodes) { const x = n.text || n.desc; if (x) console.log(`${n.cx},${n.cy} ${x}`); }
  } else {
    console.error("usage: ui.js find|bounds|has|text|texts <xml> <arg> [--bottom] [--exact]");
    process.exit(2);
  }
}
