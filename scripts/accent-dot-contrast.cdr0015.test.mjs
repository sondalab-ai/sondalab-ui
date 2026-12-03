import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const KIT = resolve(HERE, "../packages/ui-kit");
const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const read = (p) => bare(readFileSync(resolve(KIT, p), "utf8"));

const CAPPED = "oklch(from var(--slc-accent) min(l, var(--slc-edge-accent-lmax, 1)) c h)";

const body = (css, selector) => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const blocks = [...css.matchAll(new RegExp(`(?:^|[},\\s])${esc}\\s*\\{([^}]*)\\}`, "g"))].map((m) => m[1]);
  return blocks.join("\n");
};
const decl = (b, prop) => {
  const m = b.match(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+);?`));
  return m ? m[1].trim().replace(/\s+/g, " ") : null;
};

const CASES = [
  ["workbench.css", ".sl-titlebar__dot", "background-color"],
  ["components.css", ".sl-header__dot", "background-color"],
  ["components.css", ".sl-wordmark__dot", "color"],
];

for (const [file, sel, prop] of CASES) {
  test(`${sel} ${prop} is the lightness-capped accent`, () => {
    const b = body(read(file), sel);
    assert.ok(b, `${sel} rule exists in ${file}`);
    assert.equal(decl(b, prop), CAPPED);
  });
  test(`${sel} carries no colour literal`, () => {
    const b = body(read(file), sel);
    assert.ok(b, `${sel} rule exists in ${file}`);
    assert.equal(decl(b, prop), CAPPED);
    assert.doesNotMatch(b, /#[0-9a-fA-F]{3,8}\b/);
    assert.doesNotMatch(b, /\brgba?\(/);
    assert.doesNotMatch(b, /\bhsla?\(/);
  });
}

test(".sl-lockup__dot is not given the capped form", () => {
  const b = body(read("components.css"), ".sl-lockup__dot");
  assert.ok(b);
  assert.ok(!b.includes("--slc-edge-accent-lmax"));
});

test("README has an entry about the capped dots and keeps 0.36.3", () => {
  const readme = readFileSync(resolve(KIT, "README.md"), "utf8");
  assert.match(readme, /0\.36\.3/);
  const idx = readme.indexOf("0.36.3");
  const before = readme.slice(0, idx);
  assert.match(before, /dot/i);
  assert.match(before, /3:1/);
});
