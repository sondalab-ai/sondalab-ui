// score() — the pure half of the DESIGN.md eval. It reads one agent answer
// (the HTML page and the GAPS: list) and returns numbers only. It starts no
// agent and uses no network; the one side effect is a temp file for sl-audit,
// which is removed before score() returns.

import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const AGENT = join(ROOT, "packages", "ui-kit", "agent");
const CATALOG = join(AGENT, "catalog.json");
const SL_AUDIT = join(AGENT, "sl-audit.mjs");

/** Every class named in any `classes` array of catalog.json. */
function catalogClasses() {
  const out = new Set();
  const walk = (node) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        if (k === "classes" && Array.isArray(v)) v.forEach((c) => typeof c === "string" && out.add(c));
        else walk(v);
      }
    }
  };
  walk(JSON.parse(readFileSync(CATALOG, "utf8")));
  return out;
}

/** Distinct class names in the html's class attributes, in first-seen order. */
export function htmlClasses(html) {
  const seen = new Set();
  const re = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  for (const m of String(html).matchAll(re)) {
    for (const c of (m[1] ?? m[2] ?? "").split(/\s+/)) if (c) seen.add(c);
  }
  return [...seen];
}

/** Non-empty lines after the first `GAPS:` marker; 0 when there is none. */
export function countGaps(text) {
  const s = String(text ?? "");
  const i = s.indexOf("GAPS:");
  if (i < 0) return 0;
  return s
    .slice(i + "GAPS:".length)
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "").length;
}

/** R and A counts from sl-audit.mjs run on the html as a spexr App surface. */
export function auditHtml(html) {
  const dir = mkdtempSync(join(tmpdir(), "design-md-eval-"));
  try {
    const file = join(dir, "page.html");
    writeFileSync(file, String(html));
    const res = spawnSync(
      process.execPath,
      [SL_AUDIT, "--surface", "page.html", "--product", "spexr", "--substrate", "App"],
      { cwd: dir, encoding: "utf8" },
    );
    const out = res.stdout || "";
    const R = /R-violation \((\d+)\)/.exec(out);
    const A = /A-deviation \((\d+)\)/.exec(out);
    if (!R || !A) {
      throw new Error(`sl-audit gave no counts (exit ${res.status}): ${(res.stderr || out).trim()}`);
    }
    return { R: Number(R[1]), A: Number(A[1]) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Score one answer: kit classes used, made-up sl-* classes, audit counts, gaps. */
export async function score({ html = "", gaps = "" } = {}) {
  const catalog = catalogClasses();
  const used = htmlClasses(html);
  return {
    classes: used.filter((c) => catalog.has(c)).length,
    unknownSl: used.filter((c) => c.startsWith("sl-") && !catalog.has(c)),
    audit: auditHtml(html),
    gaps: countGaps(gaps),
  };
}
