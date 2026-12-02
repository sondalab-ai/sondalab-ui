// CDR-0013 — score() of the DESIGN.md eval, plus the wiring around it.
// No network, no agent, no runner: score() is pure apart from one sl-audit run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EVAL = join(ROOT, "scripts/design-md-eval");
const { score } = await import("./design-md-eval/score.mjs");

const catalog = JSON.parse(readFileSync(join(ROOT, "packages/ui-kit/agent/catalog.json"), "utf8"));
const kitClasses = [...new Set(catalog.components.flatMap((c) => c.classes))];
assert.ok(kitClasses.length >= 5);
const [k1, k2, k3, k4, k5] = kitClasses;

const page = (body) => `<!doctype html><html><body>\n${body}\n</body></html>\n`;
const kitHtml = page(
  [k1, k2, k3, k4, k5].map((c) => `<div class="${c}">x</div>`).join("\n"),
);
const handHtml = page(
  `<div class="row"><div class="box">a</div><div class="sl-bogus-one">b</div></div>`,
);

test("kit-class fixture: classes > 0, no unknown sl-*, gaps counted", async () => {
  const r = await score({
    html: kitHtml,
    gaps: "GAPS:\n- no date picker\n\n- no slider\n   \n- no tabs\n",
  });
  assert.ok(r.classes > 0);
  assert.deepEqual(r.unknownSl, []);
  assert.equal(r.gaps, 3);
});

test("hand-built fixture: fewer classes, unknown sl-* distinct", async () => {
  const kit = await score({ html: kitHtml, gaps: "" });
  const hand = await score({
    html: page(
      `<div class="sl-bogus-one sl-bogus-two">a</div><p class="sl-bogus-one ${k1}">b</p><i class="plain"></i>`,
    ),
    gaps: "",
  });
  assert.ok(hand.classes < kit.classes);
  assert.deepEqual([...hand.unknownSl].sort(), ["sl-bogus-one", "sl-bogus-two"]);
  const hand2 = await score({ html: handHtml, gaps: "" });
  assert.equal(hand2.classes, 0);
  assert.deepEqual(hand2.unknownSl, ["sl-bogus-one"]);
});

test("a class counts once however often it appears", async () => {
  const once = await score({ html: page(`<div class="${k1}"></div>`), gaps: "" });
  const many = await score({
    html: page(`<div class="${k1}"></div><div class="${k1} ${k1}"></div><span class="${k1}"></span>`),
    gaps: "",
  });
  assert.equal(once.classes, 1);
  assert.equal(many.classes, 1);
});

test("only classes listed in a catalog entry count", async () => {
  const r = await score({
    html: page(`<div class="${k1} ${k2} sl-not-in-catalog other"></div>`),
    gaps: "",
  });
  assert.equal(r.classes, 2);
  assert.deepEqual(r.unknownSl, ["sl-not-in-catalog"]);
});

test("gaps counts only non-empty lines after GAPS:", async () => {
  assert.equal((await score({ html: kitHtml, gaps: "GAPS:\none\n\n  \ntwo\n" })).gaps, 2);
  assert.equal((await score({ html: kitHtml, gaps: "GAPS:\n\n\n" })).gaps, 0);
  assert.equal((await score({ html: kitHtml, gaps: "GAPS:" })).gaps, 0);
  assert.equal((await score({ html: kitHtml, gaps: "" })).gaps, 0);
});

function cliCounts(text) {
  const dir = mkdtempSync(join(tmpdir(), "cdr13-"));
  try {
    const file = join(dir, "surface.html");
    writeFileSync(file, text);
    const res = spawnSync(
      process.execPath,
      [
        join(ROOT, "packages/ui-kit/agent/sl-audit.mjs"),
        "--surface", file, "--product", "spexr", "--substrate", "App",
      ],
      { encoding: "utf8" },
    );
    const R = Number(/R-violation \((\d+)\)/.exec(res.stdout)?.[1]);
    const A = Number(/A-deviation \((\d+)\)/.exec(res.stdout)?.[1]);
    return { R, A };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("audit carries numeric R and A counts from sl-audit (spexr, App)", async () => {
  const dirty = page(
    `<style>.x { color: #123457; transition: color 200ms; }</style><div class="${k1}"></div>`,
  );
  const expected = cliCounts(dirty);
  assert.ok(expected.R >= 1 && expected.A >= 1);
  const r = await score({ html: dirty, gaps: "" });
  assert.equal(typeof r.audit.R, "number");
  assert.equal(typeof r.audit.A, "number");
  assert.deepEqual({ R: r.audit.R, A: r.audit.A }, expected);

  const clean = await score({ html: kitHtml, gaps: "" });
  assert.deepEqual({ R: clean.audit.R, A: clean.audit.A }, cliCounts(kitHtml));
});

test("npm wiring: eval:design-md script exists, test glob unchanged", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.match(pkg.scripts["eval:design-md"] ?? "", /scripts\/design-md-eval\/run\.mjs/);
  assert.equal(pkg.scripts.test, "node --test scripts/*.test.mjs");
  assert.ok(existsSync(join(EVAL, "run.mjs")));
  assert.ok(!/design-md-eval/.test(pkg.scripts.test));
});

test("brief.md and README exist; README records the reference numbers", () => {
  const brief = readFileSync(join(EVAL, "brief.md"), "utf8");
  assert.ok(brief.trim().length > 100);
  assert.match(brief, /settings/i);
  const readme = readFileSync(join(EVAL, "README.md"), "utf8");
  assert.match(readme, /2026-11-27/);
  assert.match(readme, /reference/i);
  assert.match(readme, /\b2\b[^\n]*\b13\b/);
  assert.match(readme, /\b26\b[^\n]*\b9\b/);
  assert.match(readme, /\b27\b[^\n]*\b1\b/);
});
