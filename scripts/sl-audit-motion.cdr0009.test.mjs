import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { auditCss } from "../packages/ui-kit/agent/sl-audit.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const KIT = join(ROOT, "packages/ui-kit");
const AUDIT = join(KIT, "agent/sl-audit.mjs");
const matrix = JSON.parse(readFileSync(join(KIT, "agent/substrate-matrix.json"), "utf8"));

const run = (css, substrate = "Page", file = "x.css") =>
  auditCss({ css, allowlistBases: new Set(), substrate, matrix, file }).findings.filter(
    (f) => f.rule === "motion-tokens",
  );

test("a literal ms or s duration in transition, transition-duration, animation or animation-duration is reported with file and line", () => {
  const css = [
    ".a {",
    "  transition: opacity 200ms ease;",
    "}",
    ".b {",
    "  transition-duration: 0.3s;",
    "}",
    ".c {",
    "  animation: spin 2s linear infinite;",
    "}",
    ".d {",
    "  animation-duration: 450ms;",
    "}",
  ].join("\n");
  const found = run(css, "Page", "kit.css");
  assert.deepEqual(
    found.map((f) => f.line).sort((a, b) => a - b),
    [2, 5, 8, 11],
  );
  for (const f of found) assert.equal(f.file, "kit.css");
});

test("var(--sl-motion-*) and calc() of one are not reported, and other numbers are not durations", () => {
  const bad = ".z {\n  transition: opacity 200ms;\n}\n";
  assert.equal(run(bad).length, 1);
  const ok = [
    ".a { transition: opacity var(--sl-motion-fast) var(--sl-motion-ease); }",
    ".b { transition: opacity var(--sl-motion-mid) var(--sl-motion-enter); }",
    ".c { transition-duration: var(--sl-motion-slow); }",
    ".d { animation: pulse calc(var(--sl-motion-fast) * 20) infinite; }",
    ".e { animation-duration: calc(var(--sl-motion-mid) * 2); }",
    ".f { transition: opacity var(--sl-motion-mid) cubic-bezier(0.25, 1, 0.5, 1); }",
    ".g { transition: none; animation: none; }",
    ".h { animation: x var(--sl-motion-slow) steps(5) infinite; }",
  ].join("\n");
  assert.deepEqual(run(ok), []);
});

test("each finding names the token to use by usage", () => {
  const msg = (css) => run(css).map((f) => f.message).join("\n");
  const arrival = msg(".sl-dialog {\n  transition: opacity 200ms;\n}\n");
  assert.match(arrival, /--sl-motion-mid/);
  assert.match(arrival, /--sl-motion-enter/);

  const hover = msg(".sl-btn:hover {\n  transition: background 150ms;\n}\n");
  assert.match(hover, /--sl-motion-fast/);

  const reveal = msg(".sl-skeleton {\n  transition: opacity 600ms;\n}\n");
  assert.match(reveal, /--sl-motion-slow/);

  const ambient = msg(".sl-live__dot {\n  animation: pulse 2.4s infinite;\n}\n");
  assert.match(ambient, /--sl-motion-fast/);
  assert.match(ambient, /calc\(/);

  const state = msg('.sl-toggle[aria-pressed="true"] {\n  transition: background 200ms;\n}\n');
  assert.match(state, /--sl-motion-mid/);
  assert.match(state, /--sl-motion-ease/);
});

test("the level comes from the matrix: A for IDE, App and Page; nothing for Term", () => {
  assert.deepEqual(matrix.rules["motion-tokens"], { IDE: "A", App: "A", Page: "A", Term: "N/A" });
  const css = ".a {\n  transition: opacity 200ms;\n}\n";
  for (const s of ["IDE", "App", "Page"]) {
    const found = run(css, s);
    assert.equal(found.length, 1, s);
    assert.equal(found[0].level, "A", s);
  }
  assert.equal(run(css, "Term").length, 0);
});

test("the effect layer's .sl-fx- selectors are skipped", () => {
  const css = [
    ".sl-fx-glass {",
    "  animation: spin 7s linear infinite;",
    "}",
    ".sl-btn {",
    "  transition: color 200ms;",
    "}",
  ].join("\n");
  const found = run(css);
  assert.deepEqual(found.map((f) => f.line), [5]);
});

test("the terminal spinner keeps its literal frame clock and is not reported", () => {
  // Its period is the tui spinner token's (frames x intervalMs), not an L4 step;
  // components-token-scope.test.mjs pins it.
  const css = [
    ".sl-term-block__spin::before {",
    "  animation: sl-term-spin 800ms step-end infinite;",
    "}",
    ".x {",
    "  animation: other-spin 800ms step-end infinite;",
    "}",
  ].join("\n");
  assert.deepEqual(run(css).map((f) => f.line), [5]);
});

test("the CLI reports an advisory motion finding without failing, and nothing for Term", () => {
  const dir = mkdtempSync(join(tmpdir(), "slaudit-"));
  try {
    writeFileSync(join(dir, "m.css"), ".a {\n  transition: opacity 200ms;\n}\n");
    const go = (product) =>
      spawnSync(process.execPath, [AUDIT, "--surface", "*.css", "--product", product, "--fail-on", "R"], {
        cwd: dir,
        encoding: "utf8",
      });
    const ide = go("spexr");
    assert.equal(ide.status, 0, ide.stdout + ide.stderr);
    assert.match(ide.stdout, /A-deviation \(1\)/);
    assert.match(ide.stdout, /m\.css:2/);
    const term = go("smartctx");
    assert.equal(term.status, 0, term.stdout + term.stderr);
    assert.match(term.stdout, /A-deviation \(0\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const mdRow = (text) =>
  text
    .split("\n")
    .find((l) => l.startsWith("|") && /motion[- ]tokens/i.test(l.split("|")[1] ?? ""));
const cells = (row) => row.split("|").slice(1, -1).map((c) => c.trim());

test("docs/design-language.md has the motion-tokens matrix row and the rule in L4", () => {
  const text = readFileSync(join(ROOT, "docs/design-language.md"), "utf8");
  const row = mdRow(text);
  assert.ok(row, "motion-tokens row missing");
  assert.deepEqual(cells(row).slice(1).map((c) => c.split(/\s/)[0]), ["A", "A", "A", "N/A"]);
  const l4 = text.slice(text.indexOf("### L4"), text.indexOf("### L5"));
  assert.match(l4, /sl-audit/);
  assert.match(l4, /motion-tokens/);
});

test("the generated agent copy carries the row and no DESIGN.md is written at the root", () => {
  const text = readFileSync(join(KIT, "agent/design-language.md"), "utf8");
  assert.ok(mdRow(text), "motion-tokens row missing from agent/design-language.md");
  assert.ok(existsSync(join(KIT, "agent/DESIGN.md")));
  assert.equal(existsSync(join(ROOT, "DESIGN.md")), false);
});

test("the kit CSS reports zero motion-tokens findings after the fix", () => {
  // the check must exist and fire before a clean sweep means anything
  assert.equal(run(".a { transition: opacity 200ms; }").length, 1);
  const files = [
    ...readdirSync(KIT).filter((f) => f.endsWith(".css")).map((f) => join(KIT, f)),
    ...(existsSync(join(KIT, "themes"))
      ? readdirSync(join(KIT, "themes")).filter((f) => f.endsWith(".css")).map((f) => join(KIT, "themes", f))
      : []),
  ];
  assert.ok(files.length > 0);
  const hits = [];
  for (const file of files) {
    const css = readFileSync(file, "utf8");
    for (const f of run(css, "Page", file.slice(ROOT.length + 1))) hits.push(`${f.file}:${f.line}`);
  }
  assert.deepEqual(hits, []);
});
