// CDR-0009 — sl-audit's advisory motion-tokens check, and the kit CSS on tokens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, globSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const AUDIT = resolve(REPO, "packages/ui-kit/agent/sl-audit.mjs");
const { auditCss } = await import(AUDIT);

const MATRIX = {
  rules: { "motion-tokens": { IDE: "A", App: "A", Page: "A", Term: "N/A" } },
};

function run(css, substrate = "Page") {
  return auditCss({ css, allowlistBases: new Set(), matrix: MATRIX, substrate, file: "x.css" });
}
const motion = (res) => res.findings.filter((f) => f.rule === "motion-tokens");

test("literal ms/s durations in transition, transition-duration, animation, animation-duration are flagged with file and line", () => {
  const css = [
    ".a { transition: opacity 200ms ease; }", // 1
    ".b { transition-duration: 0.3s; }", // 2
    ".c { animation: spin 2s linear infinite; }", // 3
    ".d { animation-duration: 500ms; }", // 4
  ].join("\n");
  const f = motion(run(css));
  assert.deepEqual(f.map((x) => x.line), [1, 2, 3, 4]);
  for (const x of f) {
    assert.equal(x.file, "x.css");
    assert.equal(x.level, "A");
  }
});

test("token durations and calc() of a token raise no finding, a literal beside them does", () => {
  const ok = [
    ".a { transition: opacity var(--sl-motion-fast) var(--sl-motion-ease); }",
    ".b { transition-duration: var(--sl-motion-mid); }",
    ".c { animation: pulse calc(var(--sl-motion-fast) * 20) infinite; }",
    ".d { animation-duration: var(--sl-motion-slow); }",
    ".e { transition: none; }",
    ":root { --sl-motion-fast: 120ms; }",
  ].join("\n");
  assert.equal(motion(run(ok + "\n.bad { transition: color 150ms; }")).length, 1);
  assert.equal(motion(run(ok + "\n.bad { transition: color 150ms; }"))[0].line, 7);
});

test("each finding names the token by usage", () => {
  const msg = (css) => motion(run(css))[0].message;
  assert.match(msg(".dialog { transition: opacity 200ms; }"), /--sl-motion-mid/);
  assert.match(msg(".dialog { transition: opacity 200ms; }"), /--sl-motion-enter/);
  assert.match(msg(".tab { transition: color 200ms; }"), /--sl-motion-ease/);
  assert.match(msg(".btn:hover { transition: color 100ms; }"), /--sl-motion-fast/);
  assert.match(msg(".skeleton { transition: opacity 600ms; }"), /--sl-motion-slow/);
  assert.match(msg(".dot { animation: breathe 2.4s infinite; }"), /calc\(var\(--sl-motion-fast\) \* \d+\)/);
});

test("level comes from the matrix: A for IDE/App/Page, nothing for Term", () => {
  const css = ".a { transition: opacity 200ms; }";
  for (const s of ["IDE", "App", "Page"]) {
    const f = motion(run(css, s));
    assert.equal(f.length, 1, s);
    assert.equal(f[0].level, "A", s);
  }
  assert.equal(motion(run(css, "Term")).length, 0);
});

test("the shipped substrate matrix carries the motion-tokens row", () => {
  const m = JSON.parse(readFileSync(resolve(REPO, "packages/ui-kit/agent/substrate-matrix.json"), "utf8"));
  assert.deepEqual(m.rules["motion-tokens"], { IDE: "A", App: "A", Page: "A", Term: "N/A" });
});

test("CLI: an advisory motion finding names file:line and does not fail --fail-on R", () => {
  const dir = mkdtempSync(join(tmpdir(), "cdr0009-"));
  writeFileSync(join(dir, "a.css"), "\n.a { transition: opacity 200ms; }\n");
  const r = spawnSync(
    process.execPath,
    [AUDIT, "--surface", "*.css", "--product", "daos", "--substrate", "Page", "--fail-on", "R"],
    { cwd: dir, encoding: "utf8" },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /a\.css:2/);
  assert.match(r.stdout, /--sl-motion-/);
});

test("docs: motion-tokens row in the compliance matrix and the rule in L4", () => {
  const doc = readFileSync(resolve(REPO, "docs/design-language.md"), "utf8");
  const row = doc.split("\n").find((l) => l.startsWith("|") && /motion-tokens/.test(l));
  assert.ok(row, "matrix row missing");
  const cells = row.split("|").map((c) => c.trim()).filter(Boolean);
  assert.deepEqual(cells.slice(-4), ["A", "A", "A", "N/A"]);
  const l4 = doc.slice(doc.indexOf("### L4"), doc.indexOf("### L5"));
  assert.match(l4, /motion-tokens/);
});

test("generated outputs match gen:tokens and no root DESIGN.md exists", async () => {
  const doc = readFileSync(resolve(REPO, "docs/design-language.md"), "utf8");
  const copy = readFileSync(resolve(REPO, "packages/ui-kit/agent/design-language.md"), "utf8");
  assert.equal(copy, doc);
  assert.ok(doc.includes("motion-tokens"));
  const { buildDesignMd } = await import(resolve(REPO, "scripts/gen-design-md.mjs"));
  const built = await buildDesignMd();
  assert.equal(readFileSync(resolve(REPO, "packages/ui-kit/agent/DESIGN.md"), "utf8"), built);
  assert.equal(existsSync(resolve(REPO, "DESIGN.md")), false);
});

test("auditing packages/ui-kit CSS reports zero motion-tokens findings", () => {
  const files = globSync("packages/ui-kit/**/*.css", { cwd: REPO }).filter((f) => !f.includes("node_modules"));
  assert.ok(files.length > 0);
  // the check must be live, or "zero findings" proves nothing
  assert.equal(motion(run(".a { transition: opacity 200ms; }")).length, 1);
  const bad = [];
  for (const f of files) {
    const css = readFileSync(resolve(REPO, f), "utf8");
    for (const x of motion(auditCss({ css, allowlistBases: new Set(), matrix: MATRIX, substrate: "Page", file: f })))
      bad.push(`${f}:${x.line}`);
  }
  assert.deepEqual(bad, []);
});
