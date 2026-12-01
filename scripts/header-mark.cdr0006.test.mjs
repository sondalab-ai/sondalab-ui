// CDR-0006: sl-header__mark and sl-header__dot, the page-header form of the
// workbench title bar's product mark.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDesignMd } from "./gen-design-md.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(resolve(REPO, p), "utf8");

/** Declarations of every rule whose selector list holds exactly `selector`, merged in order. */
function declarations(css, selector) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = {};
  let found = 0;
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(",").map((s) => s.trim());
    if (!selectors.includes(selector)) continue;
    found++;
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i < 0) continue;
      out[d.slice(0, i).trim()] = d.slice(i + 1).trim().replace(/\s+/g, " ");
    }
  }
  return { found, decl: out };
}

const components = read("packages/ui-kit/components.css");
const workbench = read("packages/ui-kit/workbench.css");

test("sl-header__mark carries the product-name type", () => {
  const { found, decl } = declarations(components, ".sl-header__mark");
  assert.ok(found > 0, ".sl-header__mark is not defined in components.css");
  assert.equal(decl["font-family"], "var(--sl-font-display)");
  assert.equal(decl["font-weight"], "700");
  assert.equal(decl["font-size"], "15px");
  assert.equal(decl["letter-spacing"], "-0.04em");
  assert.equal(decl["white-space"], "nowrap");
  assert.equal(decl["color"], "var(--slc-text)");
});

test("sl-header__dot is a 5px round accent box, spaced and set 1px up", () => {
  const { found, decl } = declarations(components, ".sl-header__dot");
  assert.ok(found > 0, ".sl-header__dot is not defined in components.css");
  const size = (a, b) => decl[a] === "5px" || decl[b] === "5px";
  assert.ok(size("width", "inline-size"), "width is not 5px");
  assert.ok(size("height", "block-size"), "height is not 5px");
  assert.ok(decl["border-radius"], "the dot is not rounded");
  assert.match(decl["background"] ?? decl["background-color"] ?? "", /var\(--slc-accent\)/);
  const body = Object.values(decl).join(" ") + " " + Object.keys(decl).join(" ");
  assert.match(
    [decl["margin-left"], decl["margin-inline-start"], decl["margin"], decl["gap"]].join(" "),
    /var\(--sl-space-1\)/,
    "no --sl-space-1 gap from the name",
  );
  assert.match(body, /-1px/, "no 1px upward offset");
});

test("header mark and dot compute like the title bar's", () => {
  for (const part of ["mark", "dot"]) {
    const h = declarations(components, `.sl-header__${part}`);
    const t = declarations(workbench, `.sl-titlebar__${part}`);
    assert.ok(t.found > 0, `.sl-titlebar__${part} is missing from workbench.css`);
    assert.ok(h.found > 0, `.sl-header__${part} is missing from components.css`);
    for (const [prop, value] of Object.entries(t.decl)) {
      assert.equal(h.decl[prop], value, `${part}: ${prop} differs from the title bar`);
    }
  }
});

test("the title bar mark and dot rules keep their values", () => {
  const mark = declarations(workbench, ".sl-titlebar__mark").decl;
  assert.equal(mark["font-family"], "var(--sl-font-display)");
  assert.equal(mark["font-weight"], "700");
  assert.equal(mark["font-size"], "15px");
  assert.equal(mark["letter-spacing"], "-0.04em");
  const dot = declarations(workbench, ".sl-titlebar__dot").decl;
  assert.equal(dot["width"], "5px");
  assert.equal(dot["height"], "5px");
});

test("the header rules add no new token and use only the named ones", () => {
  const allowed = new Set(["--sl-font-display", "--slc-text", "--slc-accent", "--sl-space-1"]);
  for (const sel of [".sl-header__mark", ".sl-header__dot"]) {
    const { found, decl } = declarations(components, sel);
    assert.ok(found > 0, `${sel} is not defined`);
    for (const m of Object.values(decl).join(" ").matchAll(/var\((--[\w-]+)/g)) {
      assert.ok(allowed.has(m[1]), `${sel} reads ${m[1]}`);
    }
    for (const prop of Object.keys(decl)) assert.ok(!prop.startsWith("--"), `${sel} defines ${prop}`);
  }
});

test("catalog.md sl-header entry shows both classes with an html example", () => {
  const md = read("packages/ui-kit/agent/catalog.md");
  const start = md.search(/^###[^\n]*`sl-header`/m);
  assert.ok(start >= 0, "no sl-header entry");
  const rest = md.slice(start + 4);
  const next = rest.search(/^#{2,3} /m);
  const entry = next < 0 ? rest : rest.slice(0, next);
  assert.match(entry, /sl-header__mark/);
  assert.match(entry, /sl-header__dot/);
  const html = [...entry.matchAll(/```html\n([\s\S]*?)```/g)].map((m) => m[1]).join("\n");
  assert.match(html, /sl-header__mark/);
  assert.match(html, /sl-header__dot/);
});

test("catalog.json lists both classes under sl-header", () => {
  const json = JSON.parse(read("packages/ui-kit/agent/catalog.json"));
  const entry = json.components.find((c) => c.classes.includes("sl-header"));
  assert.ok(entry, "no sl-header component");
  assert.ok(entry.classes.includes("sl-header__mark"));
  assert.ok(entry.classes.includes("sl-header__dot"));
});

test("the Product mark rule in DESIGN.md names both classes and DESIGN.md is current", () => {
  const text = buildDesignMd();
  const line = text.split("\n").find((l) => /Product (?:name|mark)/.test(l));
  assert.ok(line, "no product mark rule");
  assert.match(line, /sl-header__mark/);
  assert.match(line, /sl-header__dot/);
  assert.equal(read("packages/ui-kit/agent/DESIGN.md"), text, "DESIGN.md is stale: run npm run gen:tokens");
});

test("design-language L3 Title bar or header entry describes the header form", () => {
  const doc = read("docs/design-language.md");
  const at = doc.search(/Title bar or header/i);
  assert.ok(at >= 0, "no Title bar or header entry");
  const entry = doc.slice(at, at + 2500);
  assert.match(entry, /sl-header__mark/);
});

test("a showcase page renders an sl-header with data-sl-product holding the mark", () => {
  const pages = ["showcase/screens.html", "showcase/index.html"].map(read);
  const ok = pages.some((html) => {
    for (const m of html.matchAll(/<(\w+)\b[^>]*>/g)) {
      const tag = m[0];
      if (!/class="[^"]*\bsl-header\b[^"]*"/.test(tag) || !/data-sl-product=/.test(tag)) continue;
      const after = html.slice(m.index + tag.length);
      const end = after.indexOf(`</${m[1]}>`);
      if (/sl-header__mark/.test(end < 0 ? after : after.slice(0, end))) return true;
    }
    return false;
  });
  assert.ok(ok, "no sl-header[data-sl-product] containing sl-header__mark");
});
