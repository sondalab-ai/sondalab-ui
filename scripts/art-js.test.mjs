import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import {
  ART_CELL_PX, HORIZON_ROWS, WATERCOLOR_SCENES, WATERCOLOR_PALETTES,
  renderPoster, renderHorizon, renderWatercolor, renderGrain, renderPosterWatercolor, toRgba,
} from "../packages/ui-kit/art-core.js";

// art.js is judged on source (what it imports, what it may never contain)
// and on what it sets, driven against a minimal fake page.

const HERE = dirname(fileURLToPath(import.meta.url));
const KIT = resolve(HERE, "../packages/ui-kit");
const js = readFileSync(resolve(KIT, "art.js"), "utf8");
const code = js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const COLOUR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/g;
const { mountArt } = await import(pathToFileURL(resolve(KIT, "art.js")).href);

/** What the fake canvas encodes a picture's layer as: a URL that names its bytes. */
const urlOf = (picture, layer) => `url("data:image/png;fake,${createHash("sha256").update(toRgba(picture, layer)).digest("hex").slice(0, 24)}")`;

/** A fake page: elements with classes, attributes and an inline style map,
 *  canvases that encode to a hash of their pixels, and observers the test
 *  drives. */
function fakePage() {
  const keys = ["Element", "MutationObserver", "ResizeObserver"];
  const saved = Object.fromEntries(keys.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const page = { observers: [], ro: [], canvases: 0 };
  const matches = (el, sel) => sel.split(",").some((s) => el.classList.contains(s.trim().slice(1)));
  class Element {
    constructor(tag, classes = [], attrs = {}) {
      const set = new Set(classes), style = new Map();
      Object.assign(this, { tagName: tag.toUpperCase(), attrs: { ...attrs }, children: [], parent: null, isConnected: true, clientWidth: 0 });
      this.classList = { contains: (c) => set.has(c), add: (c) => set.add(c), remove: (c) => set.delete(c) };
      this.style = { setProperty: (k, v) => style.set(k, v), removeProperty: (k) => style.delete(k), get: (k) => style.get(k), has: (k) => style.has(k) };
    }
    getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; }
    get nodeType() { return 1; }
    append(c) { c.parent = this; this.children.push(c); }
    matches(sel) { return matches(this, sel); }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => { for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); } };
      walk(this);
      return out;
    }
  }
  const doc = {};
  doc.documentElement = new Element("html");
  doc.body = new Element("body");
  doc.documentElement.append(doc.body);
  doc.querySelectorAll = (sel) => doc.documentElement.querySelectorAll(sel);
  doc.createElement = () => {
    page.canvases++;
    let pixels = null;
    return {
      getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (image) => { pixels = image.data; } }),
      toDataURL: () => `data:image/png;fake,${createHash("sha256").update(pixels).digest("hex").slice(0, 24)}`,
    };
  };
  globalThis.Element = Element;
  globalThis.MutationObserver = class {
    constructor(cb) { this.cb = cb; page.observers.push(this); }
    observe(target, opts) { this.target = target; this.opts = opts; }
    disconnect() { this.off = true; }
  };
  globalThis.ResizeObserver = class {
    constructor(cb) { this.cb = cb; this.targets = new Set(); page.ro.push(this); }
    observe(t) { this.targets.add(t); }
    unobserve(t) { this.targets.delete(t); }
    disconnect() { this.off = true; }
  };
  page.add = (classes, attrs = {}, width = 0) => { const e = new Element("div", classes, attrs); e.clientWidth = width; doc.body.append(e); return e; };
  page.attr = (el, name, value) => { if (value === null) delete el.attrs[name]; else el.attrs[name] = value; page.observers[0].cb([{ type: "attributes", target: el, attributeName: name }]); };
  page.resize = (el, width) => { el.clientWidth = width; page.ro[0].cb([{ target: el }]); };
  page.reclass = (el, drop, add) => { for (const c of drop) el.classList.remove(c); for (const c of add) el.classList.add(c); page.observers[0].cb([{ type: "attributes", target: el, attributeName: "class" }]); };
  page.remove = (el) => { el.isConnected = false; page.observers[0].cb([{ type: "childList", addedNodes: [], removedNodes: [el] }]); };
  page.noCanvas = () => { doc.createElement = () => ({ getContext: () => null }); };
  page.doc = doc;
  page.forget = () => { for (const [k, d] of Object.entries(saved)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]; };
  return page;
}

test("art.js draws with art-core.js, not a copy, and holds no colour", () => {
  assert.match(code, /import\s*\{[^}]*\brenderPoster\b[^}]*\brenderHorizon\b[^}]*\}\s*from\s*"\.\/art-core\.js"/);
  assert.doesNotMatch(code, /BAYER|bayerAt|const\s+ART_CELL_PX/, "no second copy of the matrix or the cell size");
  assert.deepEqual(code.match(COLOUR) ?? [], []);
  assert.doesNotMatch(code, /requestAnimationFrame|setInterval|setTimeout/, "the art never animates");
  assert.doesNotMatch(code, /\.append\(|appendChild|insertAdjacent|innerHTML/, "the module adds no element to the page");
});

test("a poster with no seed is left to the stylesheet; a seed sets its own picture", () => {
  const page = fakePage();
  try {
    const plain = page.add(["sl-art-poster", "sl-art-poster--hills"]);
    const seeded = page.add(["sl-art-poster", "sl-art-poster--hills"], { "data-sl-art-seed": "7" });
    const bare = page.add(["sl-art-poster"], { "data-sl-art-seed": "3" });
    const handle = mountArt(page.doc);
    assert.equal(plain.style.has("--_sl-art-live"), false);
    assert.equal(seeded.style.get("--_sl-art-live"), urlOf(renderPoster("hills", 7), "colour"));
    assert.equal(bare.style.get("--_sl-art-live"), urlOf(renderPoster("dawn", 3), "colour"), "the bare poster is the dawn");
    handle.stop();
  } finally { page.forget(); }
});

test("a seed change redraws the poster, text is hashed, and removing the seed gives the picture back to the stylesheet", () => {
  const page = fakePage();
  try {
    const el = page.add(["sl-art-poster", "sl-art-poster--orbit"], { "data-sl-art-seed": "1" });
    const handle = mountArt(page.doc);
    const first = el.style.get("--_sl-art-live");
    page.attr(el, "data-sl-art-seed", "2");
    assert.equal(el.style.get("--_sl-art-live"), urlOf(renderPoster("orbit", 2), "colour"));
    assert.notEqual(el.style.get("--_sl-art-live"), first);
    const before = page.canvases;
    page.attr(el, "data-sl-art-seed", "2");
    assert.equal(page.canvases, before, "the same seed is not drawn twice");
    page.attr(el, "data-sl-art-seed", "blog");
    const blog = el.style.get("--_sl-art-live");
    assert.ok(blog && blog !== urlOf(renderPoster("orbit", 2), "colour"));
    page.attr(el, "data-sl-art-seed", null);
    assert.equal(el.style.has("--_sl-art-live"), false);
    handle.stop();
  } finally { page.forget(); }
});

test("a horizon is drawn at its section's width, in whole steps, with its ink as a second layer", () => {
  const page = fakePage();
  try {
    const el = page.add(["sl-art-horizon"], { "data-sl-art-seed": "4" }, 900);
    const handle = mountArt(page.doc);
    const cols = 464, size = `0 100% / ${cols * ART_CELL_PX}px ${HORIZON_ROWS * ART_CELL_PX}px no-repeat`;
    assert.ok(cols * ART_CELL_PX >= 900 && (cols - 16) * ART_CELL_PX < 900, "the picture covers the width, by less than one step");
    const picture = renderHorizon("hills", cols, 4);
    assert.equal(el.style.get("--_sl-art-live-bg"), `${urlOf(picture, "colour")} ${size}`);
    assert.equal(el.style.get("--_sl-art-live-ink"), `${urlOf(picture, "ink")} ${size}`);
    const before = page.canvases;
    page.resize(el, 910);
    assert.equal(page.canvases, before, "a width inside the same step is not redrawn");
    page.resize(el, 1300);
    assert.ok(page.canvases > before, "a wider section is redrawn");
    assert.match(el.style.get("--_sl-art-live-bg"), / 0 100% \/ 1312px 200px no-repeat$/);
    handle.stop();
  } finally { page.forget(); }
});

test("a horizon with no seed is drawn too, a scene with no ink sets none, and a box with no width waits", () => {
  const page = fakePage();
  try {
    const dawn = page.add(["sl-art-horizon", "sl-art-horizon--dawn"], {}, 640);
    const hidden = page.add(["sl-art-horizon"], {}, 0);
    const handle = mountArt(page.doc);
    assert.equal(dawn.style.get("--_sl-art-live-bg"), `${urlOf(renderHorizon("dawn", 320, 0), "colour")} 0 100% / 640px 200px no-repeat`);
    assert.equal(dawn.style.has("--_sl-art-live-ink"), false);
    assert.equal(hidden.style.has("--_sl-art-live-bg"), false);
    page.resize(hidden, 320);
    assert.ok(hidden.style.has("--_sl-art-live-bg"), "it is drawn once it has a width");
    handle.stop();
  } finally { page.forget(); }
});

test("elements added later are drawn, and stop() disconnects every observer", () => {
  const page = fakePage();
  try {
    const handle = mountArt(page.doc);
    assert.deepEqual(page.observers[0].opts, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-sl-art-seed", "class"] });
    const wrap = page.add([]);
    const late = new globalThis.Element("div", ["sl-art-poster"], { "data-sl-art-seed": "9" });
    wrap.append(late);
    page.observers[0].cb([{ type: "childList", addedNodes: [wrap], removedNodes: [] }]);
    assert.equal(late.style.get("--_sl-art-live"), urlOf(renderPoster("dawn", 9), "colour"));
    handle.stop();
    assert.ok(page.observers.every((o) => o.off) && page.ro.every((o) => o.off));
    const after = page.add(["sl-art-poster"], { "data-sl-art-seed": "5" });
    page.observers[0].cb([{ type: "childList", addedNodes: [after], removedNodes: [] }]);
    assert.equal(after.style.has("--_sl-art-live"), false, "a stopped mount draws nothing");
  } finally { page.forget(); }
});

test("seed 0 on a poster leaves --_sl-art-live to the stylesheet and sets the blended watercolor layer", () => {
  const page = fakePage();
  try {
    const zero = page.add(["sl-art-poster", "sl-art-poster--hills"], { "data-sl-art-seed": "0" });
    const empty = page.add(["sl-art-poster"], { "data-sl-art-seed": "" });
    const handle = mountArt(page.doc);
    assert.equal(zero.style.has("--_sl-art-live"), false);
    assert.equal(empty.style.has("--_sl-art-live"), false);
    assert.ok(zero.style.has("--_sl-art-poster-blend"), "seed 0 poster gets mixed-media watercolor blend");
    assert.ok(empty.style.has("--_sl-art-poster-blend"), "unseeded poster gets mixed-media watercolor blend");
    assert.ok(zero.style.has("--_sl-art-wash-grain"), "poster gets subtle monochrome noise tile");
    assert.notEqual(zero.style.get("--_sl-art-poster-blend"), empty.style.get("--_sl-art-poster-blend"), "hills and dawn blends differ");
    handle.stop();
  } finally { page.forget(); }
});

test("an element that changes kind gives back what it held, and follows its new kind", () => {
  const page = fakePage();
  try {
    const el = page.add(["sl-art-poster"], { "data-sl-art-seed": "3" }, 640);
    const handle = mountArt(page.doc), ro = page.ro[0];
    assert.ok(el.style.has("--_sl-art-live") && !ro.targets.has(el));
    page.reclass(el, ["sl-art-poster"], ["sl-art-horizon"]);
    assert.equal(el.style.has("--_sl-art-live"), false, "the poster's picture is given back");
    assert.ok(el.style.has("--_sl-art-live-bg") && el.style.has("--_sl-art-live-ink"));
    assert.ok(ro.targets.has(el), "a horizon is observed for its width");
    page.resize(el, 1300);
    assert.match(el.style.get("--_sl-art-live-bg"), / 1312px 200px no-repeat$/);
    page.reclass(el, ["sl-art-horizon"], ["sl-art-poster"]);
    assert.ok(!el.style.has("--_sl-art-live-bg") && !el.style.has("--_sl-art-live-ink"), "the horizon's layers are given back");
    assert.equal(el.style.get("--_sl-art-live"), urlOf(renderPoster("dawn", 3), "colour"));
    assert.ok(!ro.targets.has(el), "a poster is not observed");
    page.resize(el, 900);
    assert.equal(el.style.has("--_sl-art-live-bg"), false, "a resize does not draw a horizon on a poster");
    page.reclass(el, ["sl-art-poster"], []);
    assert.equal(el.style.has("--_sl-art-live"), false, "an element with no art class holds nothing");
    handle.stop();
  } finally { page.forget(); }
});

test("an element removed from the page is forgotten and no longer observed", () => {
  const page = fakePage();
  try {
    const el = page.add(["sl-art-horizon"], {}, 640);
    const handle = mountArt(page.doc), ro = page.ro[0];
    assert.ok(ro.targets.has(el));
    page.remove(el);
    assert.ok(!ro.targets.has(el));
    const before = page.canvases;
    page.resize(el, 1300);
    assert.equal(page.canvases, before, "a forgotten element is not redrawn");
    handle.stop();
  } finally { page.forget(); }
});

test("where no canvas can encode a picture, nothing is set and the stylesheet's picture stays", () => {
  const page = fakePage();
  try {
    page.noCanvas();
    const poster = page.add(["sl-art-poster"], { "data-sl-art-seed": "4" });
    const horizon = page.add(["sl-art-horizon"], {}, 640);
    const wash = page.add(["sl-art-wash"], { "data-sl-art-seed": "2" }, 320);
    const handle = mountArt(page.doc);
    assert.equal(poster.style.has("--_sl-art-live"), false);
    assert.ok(!horizon.style.has("--_sl-art-live-bg") && !horizon.style.has("--_sl-art-live-ink"));
    assert.equal(wash.style.has("--_sl-art-wash"), false);
    handle.stop();
  } finally { page.forget(); }
});

test("renderPosterWatercolor blends every poster scene deterministically and tracks mirrored seeds", () => {
  for (const name of ["dawn", "overprint", "hills", "orbit"]) {
    const a = renderPosterWatercolor(name, 0, 1);
    const b = renderPosterWatercolor(name, 0, 1);
    const s = renderPosterWatercolor(name, 3, 1);
    assert.equal(a.width, 126);
    assert.equal(a.height, 78);
    assert.deepEqual(a.data, b.data, `${name} seed 0 is deterministic`);
    assert.notDeepEqual(a.data, s.data, `${name} seed 3 differs from seed 0`);
  }
});

test("renderWatercolor is deterministic, organic, and honours scenes, palettes, custom colours and theme", () => {
  const a1 = renderWatercolor("bloom", 64, 40, 7, { dark: true });
  const a2 = renderWatercolor("bloom", 64, 40, 7, { dark: true });
  const b  = renderWatercolor("bloom", 64, 40, 8, { dark: true });
  assert.equal(a1.data.length, 64 * 40 * 4);
  assert.deepEqual(a1.data, a2.data, "same seed reproduces identical RGBA bytes");
  assert.notDeepEqual(a1.data, b.data, "a different seed paints a different wash");

  // Every registered scene and curated palette paints visible translucent pigment with breathing room
  for (const scene of Object.keys(WATERCOLOR_SCENES)) {
    const pic = renderWatercolor(scene, 64, 40, 3, { dark: false });
    let painted = 0, transparent = 0;
    for (let i = 3; i < pic.data.length; i += 4) {
      if (pic.data[i] > 10) painted++;
      else transparent++;
    }
    assert.ok(painted > 100, `scene ${scene} paints visible pigment`);
    assert.ok(transparent > 50, `scene ${scene} leaves negative space`);
  }
  const sol = renderWatercolor("canopy", 64, 40, 2, { palette: "solaris", dark: false });
  const bot = renderWatercolor("canopy", 64, 40, 2, { palette: "botanical", dark: false });
  const min = renderWatercolor("canopy", 64, 40, 2, { palette: "mineral", dark: false });
  assert.notDeepEqual(sol.data, bot.data);
  assert.notDeepEqual(bot.data, min.data);

  const custom = renderWatercolor("tide", 64, 40, 5, { colors: [[0.9, 0.4, 0.1], [0.1, 0.6, 0.8]], dark: true });
  const light  = renderWatercolor("tide", 64, 40, 5, { colors: [[0.9, 0.4, 0.1], [0.1, 0.6, 0.8]], dark: false });
  assert.notDeepEqual(custom.data, light.data, "dark and light calibration differ");
});

test("mountArt adopts .sl-art-wash, caches wash + subtle monochrome grain, responds to seed/class/theme, and releases cleanly", () => {
  const page = fakePage();
  try {
    const cardA = page.add(["sl-art-wash", "sl-art-wash--bloom"], { "data-sl-art-seed": "7" }, 320);
    const cardB = page.add(["sl-art-wash", "sl-art-wash--bloom"], { "data-sl-art-seed": "7" }, 320);
    const handle = mountArt(page.doc);
    assert.ok(cardA.style.has("--_sl-art-wash"), "sets --_sl-art-wash on mount");
    assert.ok(cardA.style.has("--_sl-art-wash-grain"), "sets subtle monochrome --_sl-art-wash-grain on mount");
    assert.equal(cardA.style.get("--_sl-art-wash"), cardB.style.get("--_sl-art-wash"));
    assert.equal(cardA.style.get("--_sl-art-wash-grain"), cardB.style.get("--_sl-art-wash-grain"));
    assert.equal(page.canvases, 2, "identical wash key reuses cache (1 wash + 1 shared grain tile)");

    const g = renderGrain(32, 1, true);
    for (let i = 0; i < g.data.length; i += 4) {
      assert.equal(g.data[i], g.data[i + 1], "grain is monochrome (R === G)");
      assert.equal(g.data[i + 1], g.data[i + 2], "grain is monochrome (G === B)");
      assert.ok(g.data[i + 3] <= 20, "grain alpha stays subtle");
    }

    const first = cardA.style.get("--_sl-art-wash");
    page.attr(cardA, "data-sl-art-seed", "9");
    assert.notEqual(cardA.style.get("--_sl-art-wash"), first, "seed change redraws wash");

    const afterSeed = cardA.style.get("--_sl-art-wash");
    page.reclass(cardA, ["sl-art-wash--bloom"], ["sl-art-wash--canopy", "sl-art-wash--botanical"]);
    assert.notEqual(cardA.style.get("--_sl-art-wash"), afterSeed, "scene/palette class change redraws wash");

    const beforeTheme = cardA.style.get("--_sl-art-wash");
    page.doc.documentElement.attrs["data-sl-theme"] = "light";
    page.observers[1].cb([{ type: "attributes", target: page.doc.documentElement, attributeName: "data-sl-theme" }]);
    assert.notEqual(cardA.style.get("--_sl-art-wash"), beforeTheme, "theme change redraws wash");

    page.reclass(cardA, ["sl-art-wash", "sl-art-wash--canopy", "sl-art-wash--botanical"], []);
    assert.equal(cardA.style.has("--_sl-art-wash"), false, "removing .sl-art-wash releases --_sl-art-wash");
    assert.equal(cardA.style.has("--_sl-art-wash-grain"), false, "removing .sl-art-wash releases --_sl-art-wash-grain");
    handle.stop();
    assert.equal(page.observers[1].off, true, "stop() disconnects theme observer");
  } finally { page.forget(); }
});
