import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { bayerAt, rampFrame } from "../packages/ui-kit/dither-core.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..");
const KIT = resolve(REPO, "packages/ui-kit");
const read = (p) => readFileSync(resolve(REPO, p), "utf8");

/* ── a minimal DOM stub that records every layout read ─────────────────── */

const layoutReads = [];
const LAYOUT = [
  "getBoundingClientRect", "getClientRects", "offsetWidth", "offsetHeight", "offsetTop", "offsetLeft",
  "clientWidth", "clientHeight", "clientTop", "clientLeft", "scrollWidth", "scrollHeight",
  "scrollTop", "scrollLeft", "offsetParent",
];

class El {
  constructor(doc, tag) {
    this.ownerDocument = doc;
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.attrs = new Map();
    this.classes = new Set();
    this.dataset = {};
    this.style = { setProperty() {}, removeProperty() {} };
    this.hidden = false;
    const self = this;
    this.classList = {
      add: (...c) => c.forEach((x) => self.classes.add(x)),
      remove: (...c) => c.forEach((x) => self.classes.delete(x)),
      toggle(c, force) {
        const on = force === undefined ? !self.classes.has(c) : !!force;
        if (on) self.classes.add(c); else self.classes.delete(c);
        return on;
      },
      contains: (c) => self.classes.has(c),
    };
    for (const name of LAYOUT) {
      Object.defineProperty(this, name, {
        get() {
          layoutReads.push(name);
          return name.startsWith("get") ? () => (layoutReads.push(name), { width: 0, height: 0 }) : 0;
        },
      });
    }
  }
  get className() { return [...this.classes].join(" "); }
  set className(v) { this.classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  setAttribute(n, v) { this.attrs.set(n, String(v)); }
  getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null; }
  hasAttribute(n) { return this.attrs.has(n); }
  removeAttribute(n) { this.attrs.delete(n); }
  toggleAttribute(n, force) {
    const on = force === undefined ? !this.attrs.has(n) : !!force;
    if (on) this.attrs.set(n, ""); else this.attrs.delete(n);
    return on;
  }
  _adopt(n, at) {
    if (n.isFragment) {
      const kids = n.children.splice(0);
      kids.forEach((k, i) => this._adopt(k, at === undefined ? undefined : at + i));
      return;
    }
    if (typeof n === "string") return;
    n.remove?.();
    n.parentNode = n.parentElement = this;
    if (at === undefined) this.children.push(n); else this.children.splice(at, 0, n);
  }
  append(...ns) { ns.forEach((n) => this._adopt(n)); }
  appendChild(n) { this._adopt(n); return n; }
  prepend(...ns) { ns.forEach((n, i) => this._adopt(n, i)); }
  insertBefore(n, ref) {
    const i = ref ? this.children.indexOf(ref) : -1;
    this._adopt(n, i < 0 ? undefined : i);
    return n;
  }
  replaceChildren(...ns) { this.children.splice(0).forEach((c) => { c.parentNode = c.parentElement = null; }); this.append(...ns); }
  remove() {
    const p = this.parentNode;
    if (p) p.children.splice(p.children.indexOf(this), 1);
    this.parentNode = this.parentElement = null;
  }
  get firstChild() { return this.children[0] || null; }
  get lastChild() { return this.children[this.children.length - 1] || null; }
  get isConnected() { return true; }
  querySelectorAll() { return []; }
  querySelector() { return null; }
  addEventListener() {}
  removeEventListener() {}
}

function makeDoc(reduced) {
  const view = {
    matchMedia: (q) => ({ matches: !!reduced && /prefers-reduced-motion:\s*reduce/.test(q), media: q }),
    getComputedStyle: () => {
      layoutReads.push("getComputedStyle");
      return { getPropertyValue: () => "" };
    },
    requestAnimationFrame: (f) => setTimeout(f, 0),
    cancelAnimationFrame: (h) => clearTimeout(h),
  };
  const doc = {
    defaultView: view,
    createElement: (t) => new El(doc, t),
    createElementNS: (_ns, t) => new El(doc, t),
    createDocumentFragment: () => {
      const f = new El(doc, "#fragment");
      f.isFragment = true;
      return f;
    },
    createTextNode: (s) => String(s),
  };
  doc.documentElement = new El(doc, "html");
  return doc;
}

const saved = {};
beforeEach(() => {
  for (const k of ["matchMedia", "getComputedStyle"]) saved[k] = globalThis[k];
  layoutReads.length = 0;
});
afterEach(() => {
  for (const k of ["matchMedia", "getComputedStyle"]) {
    if (saved[k] === undefined) delete globalThis[k]; else globalThis[k] = saved[k];
  }
});

function setup(reduced = false) {
  const doc = makeDoc(reduced);
  globalThis.matchMedia = doc.defaultView.matchMedia;
  globalThis.getComputedStyle = doc.defaultView.getComputedStyle;
  const el = doc.createElement("span");
  doc.documentElement.append(el);
  return { doc, el };
}

const leaves = (n) => (n.children.length ? n.children.flatMap(leaves) : [n]);
const isLit = (n) => {
  for (const [k, v] of n.attrs) {
    if (/^(class|style|aria-hidden|role|id)$/.test(k)) continue;
    if (/(^|-)(lit|on|active|filled)$/.test(k) && v !== "false") return true;
  }
  for (const [k, v] of Object.entries(n.dataset)) {
    if (/^(lit|on|active|filled)$/i.test(k) && v !== "false") return true;
  }
  return [...n.classes].some((c) => /(^|[-_])(lit|on|active|filled)$/.test(c));
};
const litCount = (el) => leaves(el).filter(isLit).length;

async function mount(reduced = false) {
  const mod = await import(pathToFileURL(resolve(KIT, "motion.js")).href);
  assert.equal(typeof mod.mountLevel, "function", "motion.js must export mountLevel");
  const { el } = setup(reduced);
  const level = mod.mountLevel(el);
  return { el, level };
}

/** Lit cells expected at `v`: whole columns plus the front column by the Bayer rule. */
function expected(v) {
  const x = Math.min(1, Math.max(0, v)) * 10;
  const full = Math.floor(x);
  const frac = x - full;
  let n = full * 4;
  if (full < 10) for (let j = 0; j < 4; j++) if (bayerAt(full, j) < frac) n++;
  return n;
}

/* ── JS behaviour ──────────────────────────────────────────────────────── */

test("mountLevel builds 40 cells once and returns set and destroy", async () => {
  const { el, level } = await mount();
  assert.equal(typeof level.set, "function");
  assert.equal(typeof level.destroy, "function");
  const before = leaves(el);
  assert.equal(before.length, 40);
  level.set(0.3);
  level.set(0.9);
  level.set(0);
  const after = leaves(el);
  assert.equal(after.length, 40);
  assert.ok(after.every((n, i) => n === before[i]), "set must reuse the cells");
});

test("set(0) lights nothing, set(0.5) lights 20, set(1) lights all 40", async () => {
  const { el, level } = await mount();
  level.set(0);
  assert.equal(litCount(el), 0);
  level.set(0.5);
  assert.equal(litCount(el), 20);
  level.set(1);
  assert.equal(litCount(el), 40);
  level.set(0);
  assert.equal(litCount(el), 0);
});

test("set clamps to 0..1 and treats a non-number as 0", async () => {
  const { el, level } = await mount();
  level.set(0.5);
  level.set(-1);
  assert.equal(litCount(el), 0);
  level.set(2);
  assert.equal(litCount(el), 40);
  level.set(0.5);
  level.set("x");
  assert.equal(litCount(el), 0);
  level.set(0.5);
  level.set(NaN);
  assert.equal(litCount(el), 0);
  level.set(0.5);
  level.set(undefined);
  assert.equal(litCount(el), 0);
});

test("a fractional level dithers the front column by the Bayer rule, monotonically", async () => {
  const { el, level } = await mount();
  let prev = -1;
  for (const v of [0.025, 0.05, 0.075, 0.1, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 0.95]) {
    level.set(v);
    const n = litCount(el);
    assert.equal(n, expected(v), `level ${v}`);
    assert.ok(n >= prev, `lit count must not fall as the level rises (${v})`);
    prev = n;
  }
  // Within one column the lit count rises with the fraction.
  let front = -1;
  for (let k = 0; k <= 16; k++) {
    level.set((3 + k / 16) / 10);
    const n = litCount(el) - 12;
    assert.ok(n >= front && n >= 0 && n <= 4, `front column at ${k}/16`);
    front = n;
  }
  assert.ok(front > 0, "the front column lights some cell before it is full");
});

test("under prefers-reduced-motion set() leaves the static frame unchanged", async () => {
  const { el, level } = await mount(true);
  const snap = () => leaves(el).map((n) => (isLit(n) ? 1 : 0)).join("");
  const frame = snap();
  const n = litCount(el);
  assert.ok(n > 0 && n < 40, "a static frame is shown (partly lit)");
  // rampFrame if it exists, otherwise every other column: either lights some but not all.
  assert.ok(rampFrame({ cols: 10, rows: 4 }).some(Boolean));
  for (const v of [0, 0.5, 1, 0.3, -1, "x"]) {
    level.set(v);
    assert.equal(snap(), frame, `set(${v}) must change nothing`);
  }
});

test("set() reads no layout property", async () => {
  const { el, level } = await mount();
  layoutReads.length = 0;
  for (const v of [0, 0.2, 0.55, 1, 0.5, "x"]) level.set(v);
  assert.equal(litCount(el) >= 0, true);
  layoutReads.length = 0;
  for (const v of [0, 0.2, 0.55, 1, 0.5, "x"]) level.set(v);
  assert.deepEqual(layoutReads, [], `layout read during set: ${layoutReads}`);
});

/* ── CSS ───────────────────────────────────────────────────────────────── */

function rules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    sel: m[1].trim().replace(/\s+/g, " ").replace(/'/g, '"'),
    body: m[2].trim().replace(/\s+/g, " "),
  }));
}
const css = read("packages/ui-kit/components.css");
const levelRules = rules(css).filter((r) => r.sel.includes(".sl-level"));

test("components.css defines .sl-level in 2px cells with only role-var colours", () => {
  assert.ok(levelRules.length > 0, "no .sl-level rule in components.css");
  const all = levelRules.map((r) => r.body).join(" ; ");
  assert.match(all, /\b2px\b/);
  assert.doesNotMatch(all, /#[0-9a-f]{3,8}\b/i);
  assert.doesNotMatch(all, /\b(rgba?|hsla?|hwb|lab|lch|oklab)\(/i);
  assert.doesNotMatch(all, /\bblur\(|backdrop-filter|gradient\(/i);
  assert.match(all, /color-mix\(\s*in oklch,\s*var\(--slc-text\)\s*10%,\s*transparent\s*\)/);
  assert.match(all, /var\(--slc-accent\)/);
  // The only colours named are role-vars or keywords.
  assert.doesNotMatch(all, /\b(red|blue|green|white|black|gray|grey)\b/i);
});

test(".sl-icon-btn shows the meter and hides the icon when aria-pressed is true, the reverse when false", () => {
  const btn = rules(css).filter((r) => r.sel.includes(".sl-icon-btn") && r.sel.includes("aria-pressed"));
  const hides = (r) => /display:\s*none/.test(r.body);
  const forTrue = btn.filter((r) => /aria-pressed="true"/.test(r.sel) && !/:not\(\[aria-pressed="true"\]\)/.test(r.sel));
  const forFalse = btn.filter((r) => /aria-pressed="false"/.test(r.sel) || /:not\(\[aria-pressed="true"\]\)/.test(r.sel));
  assert.ok(forTrue.length > 0, "no rule for aria-pressed=true");
  assert.ok(forFalse.length > 0, "no rule for aria-pressed=false");
  // true: the icon is hidden and the meter is not.
  assert.ok(forTrue.some((r) => hides(r) && !r.sel.includes(".sl-level")), "icon not hidden when pressed");
  assert.ok(!forTrue.some((r) => hides(r) && r.sel.includes(".sl-level")), "meter hidden when pressed");
  // false: the meter is hidden.
  assert.ok(forFalse.some((r) => hides(r) && r.sel.includes(".sl-level")), "meter not hidden when not pressed");
});

/* ── catalog, docs, generators ─────────────────────────────────────────── */

test("catalog.json and catalog.md list .sl-level and the catalog audit passes", () => {
  const index = JSON.parse(read("packages/ui-kit/agent/catalog.json"));
  const entry = index.components.find((c) => c.classes.includes("sl-level"));
  assert.ok(entry, "catalog.json has no entry with class sl-level");
  assert.ok(entry.roleVars.includes("--slc-accent") && entry.roleVars.includes("--slc-text"));
  const md = read("packages/ui-kit/agent/catalog.md");
  assert.ok(md.includes("sl-level"));
  const r = spawnSync(process.execPath, ["--test", "scripts/catalog-audit.test.mjs"], { cwd: REPO, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("gen-design-md.mjs has a COMPONENT_PURPOSE entry for the level meter", () => {
  const src = read("scripts/gen-design-md.mjs");
  assert.match(src, /COMPONENT_PURPOSE/);
  assert.match(src, /["']?level["']?\s*:/);
});

test("the new sentence is in docs, the agent design-language.md and DESIGN.md", () => {
  const re = /meter[^.]*live input level[^.]*\bstate\b[^.]*accent/i;
  for (const p of ["docs/design-language.md", "packages/ui-kit/agent/design-language.md", "packages/ui-kit/agent/DESIGN.md"]) {
    assert.match(read(p).replace(/\s+/g, " "), re, p);
  }
});
