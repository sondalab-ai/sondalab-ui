// CDR-0013: the DESIGN.md eval. Tests score() only — no agent, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EVAL = resolve(ROOT, "scripts/design-md-eval");
const catalog = JSON.parse(readFileSync(resolve(ROOT, "packages/ui-kit/agent/catalog.json"), "utf8"));
const known = new Set(catalog.components.flatMap((c) => c.classes));

const pick = (n) => [...known].slice(0, n);
const kitHtml = (classes) =>
  `<main>${classes.map((c, i) => `<div class="${c}">x${i}</div>`).join("\n")}</main>`;

const KIT = kitHtml(pick(6));
const HAND = `<main>
<div class="settings-card"><span class="pill">a</span></div>
<button class="sl-fancy-button">Save</button>
<div class="sl-made-up sl-made-up sl-other-fake">y</div>
<div class="${pick(1)[0]}">z</div>
</main>`;

async function load() {
  return (await import(resolve(EVAL, "score.mjs"))).score;
}

test("kit-class fixture: classes > 0, unknownSl empty, gaps counted", async () => {
  const score = await load();
  const gaps = "GAPS:\nno date picker\n\n  \nno avatar upload\nno toggle group\n";
  const r = await score({ html: KIT, gaps });
  assert.ok(r.classes > 0);
  assert.deepEqual(r.unknownSl, []);
  assert.equal(r.gaps, 3);
});

test("hand-built fixture: fewer classes, made-up sl-* reported distinct", async () => {
  const score = await load();
  const kit = await score({ html: KIT, gaps: "" });
  const hand = await score({ html: HAND, gaps: "" });
  assert.ok(hand.classes < kit.classes);
  assert.deepEqual([...hand.unknownSl].sort(), ["sl-fancy-button", "sl-made-up", "sl-other-fake"]);
});

test("a class counts once however often it appears; only catalog classes count", async () => {
  const score = await load();
  const [a, b] = pick(2);
  const r = await score({
    html: `<i class="${a}"></i><i class="${a}"></i><i class="${a} ${b}"></i><i class="nope other"></i>`,
    gaps: "",
  });
  assert.equal(r.classes, 2);
});

test("audit carries numeric R and A counts; a stray colour is flagged", async () => {
  const score = await load();
  const clean = await score({ html: KIT, gaps: "" });
  assert.equal(typeof clean.audit.R, "number");
  assert.equal(typeof clean.audit.A, "number");
  const dirty = await score({
    html: `<style>.x { color: #ff00aa; background: #12ab34; }</style>${KIT}`,
    gaps: "",
  });
  assert.ok(dirty.audit.R + dirty.audit.A > clean.audit.R + clean.audit.A);
});

test("gaps is 0 when there are no lines after GAPS:", async () => {
  const score = await load();
  assert.equal((await score({ html: KIT, gaps: "" })).gaps, 0);
  assert.equal((await score({ html: KIT, gaps: "GAPS:\n\n   \n" })).gaps, 0);
  assert.equal((await score({ html: KIT })).gaps, 0);
});

test("package.json has eval:design-md; npm test glob stays at scripts/*.test.mjs", () => {
  const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
  assert.match(pkg.scripts["eval:design-md"], /scripts\/design-md-eval\/run\.mjs/);
  assert.equal(pkg.scripts.test, "node --test scripts/*.test.mjs");
  assert.ok(existsSync(resolve(EVAL, "run.mjs")));
  assert.ok(!existsSync(resolve(ROOT, "scripts/run.mjs")));
});

test("brief.md exists and README records the reference numbers", () => {
  const brief = readFileSync(resolve(EVAL, "brief.md"), "utf8");
  assert.ok(brief.trim().length > 0);
  const readme = readFileSync(resolve(EVAL, "README.md"), "utf8");
  for (const n of ["13", "26", "27"]) assert.ok(readme.includes(n));
  assert.match(readme, /reference/i);
});
