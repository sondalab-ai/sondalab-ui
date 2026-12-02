import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const KIT = resolve(ROOT, "packages/ui-kit");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");
const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

// Declarations of the rule whose selector is exactly `sel`, as ordered
// "prop: value" strings, whitespace-normalised.
function decls(css, sel) {
  const src = bare(css);
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = src.match(new RegExp(`(?:^|[}\\s;])${esc}\\s*\\{([^}]*)\\}`));
  if (!m) return null;
  return m[1].split(";").map((d) => d.trim().replace(/\s+/g, " ")).filter(Boolean);
}

const WB = read("packages/ui-kit/workbench.css");
const COMP = read("packages/ui-kit/components.css");

test("components.css .sl-header__mark has the title bar mark's declarations", () => {
  const want = decls(WB, ".sl-titlebar__mark");
  assert.ok(want && want.length > 0, "title bar mark rule readable");
  const got = decls(COMP, ".sl-header__mark");
  assert.ok(got, ".sl-header__mark is declared in components.css");
  // flex: none belongs to the title bar's flex row; compare every declaration the title bar sets.
  assert.deepEqual([...got].sort(), [...want].sort());
});

test("components.css .sl-header__dot has the title bar dot's declarations", () => {
  const want = decls(WB, ".sl-titlebar__dot");
  assert.ok(want && want.length > 0, "title bar dot rule readable");
  const got = decls(COMP, ".sl-header__dot");
  assert.ok(got, ".sl-header__dot is declared in components.css");
  assert.deepEqual([...got].sort(), [...want].sort());
  assert.ok(got.includes("margin-inline-start: var(--sl-space-1, 0.25rem)"));
  assert.ok(got.includes("vertical-align: 1px"));
});

test("catalog.md sl-header entry shows the mark and dot with an html example; catalog.json lists them", () => {
  const md = read("packages/ui-kit/agent/catalog.md");
  const i = md.search(/^#+ .*\bheader\b/im);
  assert.ok(i >= 0, "a header section exists");
  const rest = md.slice(i + 1);
  const next = rest.search(/^#{1,3} /m);
  const section = next < 0 ? rest : rest.slice(0, next);
  assert.match(section, /sl-header__mark/);
  assert.match(section, /sl-header__dot/);
  assert.match(section, /```html[\s\S]*sl-header__mark[\s\S]*```/);
  const json = JSON.parse(read("packages/ui-kit/agent/catalog.json"));
  const h = json.components.find((c) => c.classes.includes("sl-header"));
  assert.ok(h, "sl-header in catalog.json");
  assert.ok(h.classes.includes("sl-header__mark"));
  assert.ok(h.classes.includes("sl-header__dot"));
});

test("docs/design-language.md L3 Title bar names the header mark", () => {
  const doc = read("docs/design-language.md");
  const i = doc.search(/Title bar/);
  assert.ok(i >= 0);
  const window = doc.slice(i, i + 3000);
  assert.match(window, /sl-header__mark/);
  assert.match(window, /page-header form/i);
});

test("generated DESIGN.md Product mark rule names the header mark and dot", () => {
  const md = read("DESIGN.md");
  const i = md.search(/Product mark/i);
  assert.ok(i >= 0, "Product mark rule exists");
  const w = md.slice(i, i + 2000);
  assert.match(w, /sl-header__mark/);
  assert.match(w, /sl-header__dot/);
  const gen = read("scripts/gen-design-md.mjs");
  assert.match(gen, /sl-header__mark/);
  assert.match(gen, /sl-header__dot/);
});

test("showcase has one sl-header with data-sl-product holding the mark and dot", () => {
  const html = read("showcase/index.html");
  const headers = [...html.matchAll(/<header\b[^>]*\bsl-header\b[^>]*>[\s\S]*?<\/header>/g)]
    .map((m) => m[0])
    .filter((h) => /data-sl-product\s*=/.test(h.match(/^<header\b[^>]*>/)[0]));
  assert.equal(headers.length, 1);
  assert.match(headers[0], /sl-header__mark/);
  assert.match(headers[0], /sl-header__dot/);
});

test("no new --sl- token is introduced by the header mark", () => {
  const rule = (decls(COMP, ".sl-header__mark") || []).concat(decls(COMP, ".sl-header__dot") || []);
  assert.ok(rule.length > 0, "header mark rules exist");
  const used = new Set(rule.flatMap((d) => [...d.matchAll(/--sl-[\w-]+/g)].map((m) => m[0])));
  const tokens = read("packages/ui-kit/tokens.css");
  for (const t of used) assert.ok(tokens.includes(`${t}:`), `${t} is defined in tokens.css`);
});
