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

// Declarations (property -> value, in order) of every plain rule whose selector
// list contains exactly `selector`.
function decls(css, selector) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (const m of bare(css).matchAll(re)) {
    const sels = m[1].split(",").map((s) => s.trim());
    if (!sels.includes(selector)) continue;
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i < 0) continue;
      out.push([d.slice(0, i).trim(), d.slice(i + 1).trim().replace(/\s+/g, " ")]);
    }
  }
  return out;
}
const norm = (list) => list.map(([p, v]) => `${p}: ${v}`).sort();

const WORKBENCH = readFileSync(resolve(KIT, "workbench.css"), "utf8");
const COMPONENTS = readFileSync(resolve(KIT, "components.css"), "utf8");

test("sl-header__mark declares the same declarations as sl-titlebar__mark", () => {
  const ref = decls(WORKBENCH, ".sl-titlebar__mark");
  assert.ok(ref.length > 0, "title bar mark must exist in workbench.css");
  const got = decls(COMPONENTS, ".sl-header__mark");
  assert.deepEqual(norm(got), norm(ref));
});

test("sl-header__dot declares the same declarations as sl-titlebar__dot", () => {
  const ref = decls(WORKBENCH, ".sl-titlebar__dot");
  assert.ok(ref.length > 0, "title bar dot must exist in workbench.css");
  const got = decls(COMPONENTS, ".sl-header__dot");
  assert.deepEqual(norm(got), norm(ref));
  const flat = norm(got).join(";");
  assert.match(flat, /margin-inline-start: var\(--sl-space-1, 0\.25rem\)/);
  assert.match(flat, /vertical-align: 1px/);
});

test("catalog.md sl-header entry documents the mark and dot with an html example", () => {
  const md = readFileSync(resolve(KIT, "agent/catalog.md"), "utf8");
  assert.match(md, /sl-header__mark/);
  assert.match(md, /sl-header__dot/);
  assert.match(md, /<[^>]*class="[^"]*sl-header__mark/);
});

test("catalog.json lists sl-header__mark and sl-header__dot", () => {
  const json = readFileSync(resolve(KIT, "agent/catalog.json"), "utf8");
  JSON.parse(json);
  assert.match(json, /sl-header__mark/);
  assert.match(json, /sl-header__dot/);
});

test("design-language L3 Title bar entry names the header mark", () => {
  const md = read("docs/design-language.md");
  const i = md.search(/Title bar/);
  assert.ok(i >= 0, "Title bar entry exists");
  const entry = md.slice(i, i + 2500);
  assert.match(entry, /sl-header__mark/);
});

test("generated DESIGN.md Product mark rule names the header mark and dot", () => {
  const p = existsSync(resolve(ROOT, "DESIGN.md")) ? "DESIGN.md" : "packages/ui-kit/agent/DESIGN.md";
  const md = read(p);
  const i = md.search(/Product mark/i);
  assert.ok(i >= 0, "Product mark rule exists");
  const rule = md.slice(i, i + 2500);
  assert.match(rule, /sl-header__mark/);
  assert.match(rule, /sl-header__dot/);
  const gen = read("scripts/gen-design-md.mjs");
  assert.match(gen, /sl-header__mark/);
  assert.match(gen, /sl-header__dot/);
});

test("showcase has one sl-header with data-sl-product holding the mark and dot", () => {
  const html = read("showcase/index.html");
  const headers = [...html.matchAll(/<(\w+)\b[^>]*>[\s\S]*?<\/\1>/g)]
    .filter((m) => {
      const open = m[0].match(/^<[^>]*>/)[0];
      return /class="[^"]*\bsl-header\b[^"]*"/.test(open) && /data-sl-product=/.test(open)
        && /sl-header__mark/.test(m[0]) && /sl-header__dot/.test(m[0]);
    });
  assert.equal(headers.length, 1);
});
