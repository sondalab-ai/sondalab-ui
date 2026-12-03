// score() — the pure half of the DESIGN.md eval. It reads one agent answer
// (the HTML page and the GAPS: list) and returns numbers only. It starts no
// agent and uses no network; the one side effect is a temp file for sl-audit,
// which is removed before score() returns.

import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import {
  allowlistForProduct,
  auditCss,
  auditEffectsRuntime,
  resolveAccentEntry,
} from "../../packages/ui-kit/agent/sl-audit.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const KIT = join(ROOT, "packages", "ui-kit");
const AGENT = join(KIT, "agent");
const CATALOG = join(AGENT, "catalog.json");
// The token CSS sl-audit builds its colour allowlist from (its TOKEN_CSS).
const TOKEN_CSS = ["tokens.css", "themes/light.css", "themes/dark.css", "themes/high-contrast.css"];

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

const PRODUCT = "spexr";
const SUBSTRATE = "App";

/** Everything `sl-audit --product spexr --substrate App` loads before it reads
 * a file, resolved the way its main() resolves it. Loaded once, at import, so
 * the temp file lives for milliseconds: a child `node sl-audit.mjs` kept it in
 * tmpdir for the whole process start-up, long enough for a concurrent test
 * file that snapshots tmpdir to see it (and for theirs to show up in ours). */
function loadAuditConfig() {
  const json = (p) => JSON.parse(readFileSync(p, "utf8"));
  let neutrals = null;
  try {
    neutrals = json(join(KIT, "neutrals.json"));
  } catch {
    /* sl-audit warns and runs on the theme CSS alone */
  }
  const cssTexts = [];
  for (const rel of TOKEN_CSS) {
    try {
      cssTexts.push(readFileSync(join(KIT, rel), "utf8"));
    } catch {
      /* a theme file may be absent — sl-audit skips it too */
    }
  }
  const registry = json(join(AGENT, "accent-registry.json"));
  const matrix = json(join(AGENT, "substrate-matrix.json"));
  let blessed = { deviations: [] };
  try {
    blessed = json(join(AGENT, "blessed", `${PRODUCT}.json`));
  } catch {
    /* no blessed file — none */
  }
  return {
    allowlistBases: allowlistForProduct({ cssTexts, neutrals, product: PRODUCT }),
    accentEntry: resolveAccentEntry(registry, PRODUCT),
    blessed,
    declaredTier: matrix.tiers?.[PRODUCT] || blessed.tier || null,
    matrix,
  };
}

const CATALOG_CLASSES = catalogClasses();
const AUDIT_CONFIG = loadAuditConfig();

/** R and A counts from sl-audit.mjs run on the html, written to a temp file,
 * as a spexr App surface — the same findings its CLI prints, counted.
 * The temp dir sits beside this module, not in os.tmpdir(): `node --test` runs
 * test files in parallel processes, and other files snapshot os.tmpdir() around
 * their own work, so a dir of ours appearing there mid-window fails them. */
export function auditHtml(html) {
  const dir = mkdtempSync(join(HERE, ".audit-tmp-"));
  try {
    // No .html extension: a repo test that walks for pages must not pick up a
    // file that exists for milliseconds and is gone before it is read.
    const file = join(dir, "answer.tmp");
    writeFileSync(file, String(html));
    const text = readFileSync(file, "utf8");
    const { allowlistBases, accentEntry, blessed, declaredTier, matrix } = AUDIT_CONFIG;
    const findings = [
      ...auditCss({
        css: text,
        allowlistBases,
        accentEntry,
        blessed,
        declaredTier,
        substrate: SUBSTRATE,
        matrix,
        file: "page.html",
      }).findings,
      ...auditEffectsRuntime([{ file: "page.html", text }], { blessed }),
    ];
    return {
      R: findings.filter((f) => f.level === "R").length,
      A: findings.filter((f) => f.level === "A").length,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Score one answer: kit classes used, made-up sl-* classes, audit counts, gaps. */
export async function score({ html = "", gaps = "" } = {}) {
  const catalog = CATALOG_CLASSES;
  const used = htmlClasses(html);
  return {
    classes: used.filter((c) => catalog.has(c)).length,
    unknownSl: used.filter((c) => c.startsWith("sl-") && !catalog.has(c)),
    audit: auditHtml(html),
    gaps: countGaps(gaps),
  };
}
