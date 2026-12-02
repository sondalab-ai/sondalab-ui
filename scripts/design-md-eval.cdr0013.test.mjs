// CDR-0013 — score() of the DESIGN.md eval, plus the wiring around it.
// Fixtures are built inline from catalog.json so the tests need no extra files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EVAL_DIR = join(ROOT, "scripts", "design-md-eval");
const AUDIT = join(ROOT, "packages", "ui-kit", "agent", "sl-audit.mjs");
const catalog = JSON.parse(readFileSync(join(ROOT, "packages", "ui-kit", "agent", "catalog.json"), "utf8"));
const catalogClasses = [...new Set(catalog.components.flatMap((c) => c.classes))];

const loadScore = async () => (await import("./design-md-eval/score.mjs")).score;

const kitHtml = (names) =>
  `<main>${names.map((n) => `<div class="${n}">x</div>`).join("\n")}</main>`;

const handHtml = `<main>
<div class="sl-fake-card" style="border:1px solid #777">a</div>
<div class="sl-fake-card">b</div>
<span class="sl-fake-pill">c</span>
<span class="layout">d</span>
</main>`;

test("kit-class html: classes > 0, unknownSl empty, gaps counts non-empty lines", async () => {
  const score = await loadScore();
  const r = await score({ html: kitHtml(catalogClasses.slice(0, 3)), gaps: "- one\n\n- two\n   \n- three\n" });
  assert.ok(r.classes > 0);
  assert.deepEqual([...r.unknownSl], []);
  assert.equal(r.gaps, 3);
});

test("hand-built html scores fewer classes and lists distinct unknown sl-* classes", async () => {
  const score = await loadScore();
  const kit = await score({ html: kitHtml(catalogClasses.slice(0, 3)), gaps: "" });
  const hand = await score({ html: handHtml, gaps: "" });
  assert.ok(hand.classes < kit.classes);
  assert.deepEqual([...hand.unknownSl].sort(), ["sl-fake-card", "sl-fake-pill"]);
});

test("a class counts once however often it appears; non-catalog classes do not count", async () => {
  const score = await loadScore();
  const [a, b] = catalogClasses;
  const once = await score({ html: kitHtml([a, b]), gaps: "" });
  const many = await score({ html: kitHtml([a, a, a, b, b, "plain-class"]), gaps: "" });
  assert.equal(once.classes, 2);
  assert.equal(many.classes, 2);
  assert.deepEqual([...many.unknownSl], []);
});

test("gaps is 0 when there are no gap lines", async () => {
  const score = await loadScore();
  assert.equal((await score({ html: kitHtml([catalogClasses[0]]), gaps: "" })).gaps, 0);
  assert.equal((await score({ html: kitHtml([catalogClasses[0]]), gaps: "\n  \n" })).gaps, 0);
  assert.equal((await score({ html: kitHtml([catalogClasses[0]]) })).gaps, 0);
});

test("audit R and A match sl-audit run with --surface tmpfile --product spexr --substrate App", async () => {
  const score = await loadScore();
  const html = `<div class="${catalogClasses[0]}" style="color:#123456;border:1px solid #abcdef">x</div>`;
  const dir = mkdtempSync(join(tmpdir(), "cdr0013-"));
  try {
    writeFileSync(join(dir, "s.html"), html);
    const out = spawnSync(
      process.execPath,
      [AUDIT, "--surface", "s.html", "--product", "spexr", "--substrate", "App"],
      { cwd: dir, encoding: "utf8" },
    ).stdout;
    const R = Number(/R-violation \((\d+)\)/.exec(out)[1]);
    const A = Number(/A-deviation \((\d+)\)/.exec(out)[1]);
    const r = await score({ html, gaps: "" });
    assert.equal(typeof r.audit.R, "number");
    assert.equal(typeof r.audit.A, "number");
    assert.equal(r.audit.R, R);
    assert.equal(r.audit.A, A);
    assert.ok(R >= 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("package.json has eval:design-md running run.mjs; npm test glob does not reach it", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.match(pkg.scripts["eval:design-md"], /scripts\/design-md-eval\/run\.mjs/);
  assert.equal(pkg.scripts.test, "node --test scripts/*.test.mjs");
  assert.ok(existsSync(join(EVAL_DIR, "run.mjs")));
});

test("brief.md exists and README records the reference numbers", () => {
  const brief = readFileSync(join(EVAL_DIR, "brief.md"), "utf8");
  assert.ok(brief.trim().length > 100);
  const readme = readFileSync(join(EVAL_DIR, "README.md"), "utf8");
  for (const n of ["2", "13", "26", "9", "27", "1"]) assert.match(readme, new RegExp(`\\b${n}\\b`));
  assert.match(readme, /reference/i);
});
