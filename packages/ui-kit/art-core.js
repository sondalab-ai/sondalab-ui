/* @sondalab/ui-kit — art-core.js
   The procedural art: the four posters and the two horizons, each drawn from
   shapes and a seed onto a grid of cells, through the kit's Bayer matrix
   (dither-core.js). Pure maths: no DOM, runs in Node. scripts/gen-art.mjs
   renders seed 0 of each into components.css (the picture a page shows with
   no JavaScript); art.js renders any seed in the browser.

   A picture is `{ cols, rows, cells, palette, ink }`: `cells` holds one
   palette index per cell; index 0 is the print's paper on a poster and the
   clear page on a horizon; `ink` is the index the page's own text colour
   paints (-1 when the picture has none).

   COLOUR: the palettes below are the art's own fixed house colours (owner,
   2026-11-11). They follow no theme and no product; only the ink does. */

import { bayerAt } from "./dither-core.js";

/** The art's cell, in CSS px. The dither hover keeps its own 3px cell. */
export const ART_CELL_PX = 2;
/** The poster frame, in cells: a golden rectangle (126 / 78 = 1.615). */
export const POSTER_COLS = 126, POSTER_ROWS = 78;
/** A horizon's height, in cells (200px), and the rows from its top through
 *  which it dissolves into the page (44 rows, 88px). */
export const HORIZON_ROWS = 100;
const HORIZON_FADE = 44;

const hash = (i, j) => { let h = (i * 374761393 + j * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/* ── shapes: a predicate over a cell's centre, with the box it can fill ── */
const ALL = [-Infinity, -Infinity, Infinity, Infinity];
const shape = (f, box = ALL) => { f.box = box; return f; };
const boxOf = (f) => f.box ?? ALL;
const disc = (cx, cy, r) => shape((x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, [cx - r, cy - r, cx + r, cy + r]);
const ring = (cx, cy, r, w) => shape((x, y) => { const d = Math.hypot(x - cx, y - cy); return d <= r && d > r - w; }, [cx - r, cy - r, cx + r, cy + r]);
const rect = (x0, y0, w, h) => shape((x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h, [x0, y0, x0 + w, y0 + h]);
const and = (...f) => shape((x, y) => f.every((p) => p(x, y)), f.map(boxOf).reduce((a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]));
const or = (...f) => shape((x, y) => f.some((p) => p(x, y)), f.map(boxOf).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]));
/** A disc whose radius breathes with the angle: a pebble, not a circle. */
const blob = (cx, cy, r, s = 0, a = 0.09, b = 0.05) => shape((x, y) => {
  const t = Math.atan2(y - cy, x - cx);
  return Math.hypot(x - cx, y - cy) <= r * (1 + a * Math.sin(2 * t + s) + b * Math.sin(3 * t + 2.1 * s));
}, [cx - r * (1 + a + b), cy - r * (1 + a + b), cx + r * (1 + a + b), cy + r * (1 + a + b)]);
/** A dome: everything under a parabola with its top at (cx, top), down to `bottom`. */
const hill = (cx, top, w, drop, bottom) => { const half = w * Math.sqrt(Math.max(0, bottom - top) / drop); return shape((x, y) => y >= top + ((x - cx) / w) ** 2 * drop, [cx - half, top, cx + half, bottom]); };
/** A ring on an ellipse turned by `phi`; `half` keeps its near (+1) or far (-1) side. */
const orbit = (cx, cy, a, b, phi, w, half = 0) => {
  const c = Math.cos(phi), s = Math.sin(phi);
  return shape((x, y) => {
    const u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c;
    if (half && v * half < 0) return false;
    return Math.abs(Math.hypot(u / a, v / b) - 1) * Math.min(a, b) < (w / 2) * (1 + 0.2 * Math.abs(u / a));
  }, [cx - a * (1 + (0.6 * w) / Math.min(a, b)) - 1, cy - a * (1 + (0.6 * w) / Math.min(a, b)) - 1, cx + a * (1 + (0.6 * w) / Math.min(a, b)) + 1, cy + a * (1 + (0.6 * w) / Math.min(a, b)) + 1]);
};
/** A leaf: two arcs that meet in a point at each end, turned by `phi`. */
const leaf = (cx, cy, len, wid, phi) => {
  const c = Math.cos(phi), s = Math.sin(phi);
  return shape((x, y) => { const u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c; return Math.abs(u) <= len && Math.abs(v) <= wid * (1 - (u / len) ** 2); }, [cx - len - wid, cy - len - wid, cx + len + wid, cy + len + wid]);
};
const stemX = (x0, y0, sway, period, y) => x0 + sway * Math.sin((y0 - y) / period);
/** A stem: a band 2 cells wide that sways as it climbs from (x0, y0) to y1. */
const stem = (x0, y0, y1, sway, period) => shape((x, y) => y <= y0 && y >= y1 && Math.abs(x - stemX(x0, y0, sway, period, y)) <= 1, [x0 - Math.abs(sway) - 1, y1, x0 + Math.abs(sway) + 1, y0]);
/** A soft cloud: three discs on a flat base. */
const cloud = (cx, cy, k) => and(or(disc(cx, cy, 4 * k), disc(cx + 5 * k, cy - 1.5 * k, 5 * k), disc(cx + 11 * k, cy, 4 * k), rect(cx - 2 * k, cy, 15 * k, 3 * k)), shape((x, y) => y < cy + 3 * k));
/** A four-point sparkle, 5 cells across. */
const sparkle = (x, y) => or(rect(x - 2.5, y - 0.5, 5, 1), rect(x - 0.5, y - 2.5, 1, 5));

/**
 * A grid of palette indices and its `put(colour, inside, tone, over)`: sets
 * every cell whose centre is inside the shape and whose tone (0..1, or a
 * function of the centre) beats the Bayer threshold. A later form stands in
 * front; `over` maps the index under it to the one the two inks make together.
 * A shape's box only saves work: with `clip` false every cell is tested, and
 * the picture must be the same (scripts/art.test.mjs).
 */
function sheet(cols, rows, clip = true) {
  const cells = new Uint8Array(cols * rows);
  const put = (c, inside, tone = 1, over = null) => {
    const b = clip ? boxOf(inside) : ALL;
    const i0 = Math.max(0, Math.floor(b[0])), i1 = Math.min(cols, Math.ceil(b[2])), j0 = Math.max(0, Math.floor(b[1])), j1 = Math.min(rows, Math.ceil(b[3]));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const x = i + 0.5, y = j + 0.5;
      if (!inside(x, y)) continue;
      const t = typeof tone === "function" ? tone(x, y) : tone;
      if (t <= bayerAt(i, j)) continue;
      const k = j * cols + i, under = cells[k];
      cells[k] = over && over[under] !== undefined ? over[under] : c;
    }
  };
  return { cells, put };
}

/** A seeded generator (mulberry32): the same seed gives the same numbers on
 *  every machine. */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** What a scene varies by: `pick(lo, hi, canon)` is `canon` at seed 0 and a
 *  seeded value in lo..hi otherwise; `h` is the cell hash, moved by the seed. */
function vary(seed) {
  const r = rng(seed);
  return { pick: (lo, hi, canon) => (seed ? lo + (hi - lo) * r() : canon), h: (i, j) => hash(i + seed * 131, j + seed * 71) };
}

/** A plant: a swaying stem in `ink`, leaves in pairs, a bud in `bud`. */
function plant(put, x0, y0, y1, sway, period, bud, ink) {
  put(ink, stem(x0, y0, y1, sway, period));
  for (let y = y0 - 7; y > y1 + 4; y -= 8) {
    const x = stemX(x0, y0, sway, period, y);
    for (const side of [-1, 1]) put(ink, leaf(x + side * 4.9, y - 2.8, 5.2, 2.1, side * -0.58));
  }
  put(bud, disc(stemX(x0, y0, sway, period, y1), y1 - 2, 3.4));
}

/** The sea under a horizon line: flat, deepening through the matrix. */
const sea = (put, W, H, HZ, flat, deep) => { put(flat, rect(0, HZ, W, H - HZ)); put(deep, rect(0, HZ, W, H - HZ), (x, y) => 0.75 * ((y - HZ) / (H - HZ)) ** 1.6); };
/** Short wavelets on the sea, on rows a hash spaces, away from `keep`. */
const wavelets = (put, c, W, H, HZ, v, keep) => put(c, shape((x, y) => {
  const r = Math.floor((y - HZ - 4) / 4), at = HZ + 4 + r * 4 + Math.floor(v.h(r, 5) * 3);
  if (r < 0 || Math.floor(y) !== at || keep(x)) return false;
  const u = x + v.h(r, 9) * 11, slot = Math.floor(u / 9);
  return v.h(slot, r + 17) > 0.45 && u - slot * 9 < 2 + 5 * v.h(slot, r + 31);
}, [0, HZ + 4, W, H]), (x, y) => 1 - (y - HZ) / (H - HZ) * 0.7);

/** The posters: a print on its own paper, `palette[0]`. */
export const POSTERS = {
  dawn: {
    //         paper      pink       yellow     sun        sea        mint       ink        deep sea
    palette: ["#FBEBD8", "#FF8FA3", "#FFD166", "#FF5A36", "#4F52D9", "#5FE0BD", "#1E1B3A", "#3A3CB8"],
    draw(put, W, H, v) {
      const HZ = 50, sx = v.pick(36, 58, 44), f1 = v.pick(0, 6.28, 0.6), f2 = v.pick(0, 6.28, 2), f3 = v.pick(0, 6.28, 3.4);
      const d = (x, y) => Math.hypot(x - sx, y - HZ), sky = rect(0, 0, W, HZ);
      put(1, sky, (x, y) => 0.85 * Math.max(0, 1 - (d(x, y) - 26) / 56) ** 1.3);
      put(2, sky, (x, y) => 1.05 * Math.max(0, 1 - (d(x, y) - 24) / 20));
      put(0, cloud(v.pick(74, 96, 84), v.pick(10, 20, 15), 1));
      put(0, cloud(v.pick(6, 20, 12), v.pick(20, 28, 24), 0.7));
      const far = (x) => (9 + 8 * Math.sin(x / 13 + f1) + 4 * Math.sin(x / 5.1 + f2)) * Math.min(1, Math.max(0, (x - 66) / 16));
      const near = (x) => (5 + 5 * Math.sin(x / 9 + f3) + 2 * Math.sin(x / 3.7)) * Math.min(1, Math.max(0, (x - 86) / 12));
      const range = and(sky, shape((x, y) => y >= HZ - far(x)));
      put(5, range);
      put(6, range, (x) => 0.32 * Math.max(0, Math.cos(x / 13 + f1)));
      put(7, and(sky, shape((x, y) => y >= HZ - near(x))));
      put(3, and(disc(sx, HZ, 24), sky));
      sea(put, W, H, HZ, 4, 7);
      const path = (half, k) => shape((x, y) => Math.floor((y - HZ) / 2) % 2 === 1 && Math.abs(x - sx - 2.5 * Math.sin(y * 0.55)) < half - (y - HZ) * k, [0, HZ + 2, W, H]);
      put(3, path(25, 0.78), (x, y) => 1.15 - (y - HZ) / 30);
      put(2, path(9, 0.3), (x, y) => 0.7 - (y - HZ) / 26);
      wavelets(put, 1, W, H, HZ, v, (x) => Math.abs(x - sx) < 30);
    },
  },
  overprint: {
    //         paper      magenta    blue       violet     yellow     orange     ink        green
    palette: ["#EAE4FF", "#FF3D8B", "#2D7FF9", "#5B2DD6", "#FFC93C", "#FF7A2F", "#1E1B3A", "#2FB36B"],
    draw(put, W, H, v) {
      const mx = v.pick(40, 52, 46), my = v.pick(36, 44, 40), mr = v.pick(24, 29, 27);
      const bx = v.pick(72, 84, 78), by = v.pick(38, 46, 43), br = v.pick(23, 28, 26);
      put(1, blob(mx, my, mr, v.pick(0, 6.28, 0.4)));
      put(2, blob(bx, by, br, v.pick(0, 6.28, 2.2)), (x) => 1.2 - Math.max(0, (x - bx) / (br + 1)) ** 1.5, { 1: 3 });
      put(4, blob(v.pick(26, 38, 31), v.pick(16, 24, 20), v.pick(12, 16, 14.5), v.pick(0, 6.28, 1.3), 0.12, 0.07), 1, { 1: 5 });
      put(4, blob(bx + 20, by - 27, 6.5, 4, 0.14, 0.08), 1, { 2: 7 });
      put(1, blob(bx + 30, by + 21, 4.2, 0.8, 0.12, 0.06));
      // spores drift off the blue where it dissolves: 2 × 2 dots, thinning
      const x0 = bx + br - 4;
      put(2, shape((x, y) => {
        const u = x - x0, gx = Math.floor(u / 4), gy = Math.floor(y / 4);
        if (u < 0 || u - gx * 4 >= 2 || y - gy * 4 >= 2) return false;
        return v.h(gx, gy) < 0.62 * Math.max(0, 1 - u / 26) * Math.max(0, 1 - Math.abs(y - by) / (br + 2));
      }, [x0, by - br - 2, W, by + br + 2]));
    },
  },
  hills: {
    //         paper      coral      yellow     pink       blue       ink        mint
    palette: ["#DDF5EA", "#FF6B5E", "#FFC93C", "#FF9EC4", "#3D6BFF", "#1E1B3A", "#58D6A8"],
    draw(put, W, H, v) {
      const ux = v.pick(72, 96, 84), uy = v.pick(22, 32, 27);
      put(3, ring(ux, uy, 23, 1.2));
      put(3, disc(ux, uy, 16));
      put(2, disc(ux, uy, 16), (x, y) => 0.9 - Math.hypot(x - ux + 6, y - uy + 6) / 17);
      const dome = (c, cx, top, w, drop, lit) => { const f = hill(cx, top, w, drop, H); put(c, f); put(5, and(f, shape((x) => x > cx + lit)), (x) => Math.min(0.45, ((x - cx - lit) / w) * 0.5)); };
      dome(4, v.pick(92, 108, 100), v.pick(30, 40, 34), 34, 34, 4);
      dome(2, v.pick(52, 68, 60), v.pick(42, 50, 46), 30, 26, 4);
      dome(6, v.pick(104, 120, 112), v.pick(58, 66, 62), 30, 16, 2);
      const fx = v.pick(8, 24, 16), ft = v.pick(36, 46, 40), on = (x) => ft + ((x - fx) / 40) ** 2 * 36;
      dome(1, fx, ft, 40, 36, 6);
      plant(put, fx + 6, on(fx + 6) + 4, v.pick(12, 20, 14), 2.2, 7, 2, 5);
      plant(put, fx + 22, on(fx + 22) + 2, v.pick(24, 32, 27), -1.8, 6, 3, 5);
    },
  },
  orbit: {
    //         paper      lilac      coral      yellow     mint       pink       deep
    palette: ["#17153B", "#B8A9FF", "#FF6B5E", "#FFD166", "#58E6B5", "#FF8FC7", "#2A2670"],
    draw(put, W, H, v) {
      const px = v.pick(46, 72, 54), py = v.pick(36, 44, 40), phi = v.pick(-0.45, -0.15, -0.32), c = Math.cos(phi), s = Math.sin(phi);
      const on = (a, b, t) => [px + a * Math.cos(t) * c - b * Math.sin(t) * s, py + a * Math.cos(t) * s + b * Math.sin(t) * c];
      const all = rect(0, 0, W, H);
      put(6, all, (x, y) => 0.55 * Math.max(0, 1 - Math.hypot((x - 92) / 46, (y - 18) / 26)));
      put(6, all, (x, y) => 0.4 * Math.max(0, 1 - Math.hypot((x - 14) / 30, (y - 66) / 22)));
      put(1, and(all, shape((x, y) => v.h(Math.floor(x), Math.floor(y)) > 0.988 && (x - px) ** 2 + (y - py) ** 2 > 1600)));
      put(3, and(all, shape((x, y) => v.h(Math.floor(x) + 91, Math.floor(y) + 17) > 0.997)));
      for (const [x, y] of [[80, 9], [16, 14], [112, 58]]) put(1, sparkle(x, y));
      const rings = (half) => { put(1, orbit(px, py, 46, 15, phi, 1.5, half)); put(1, orbit(px, py, 31, 9.5, phi, 1.5, half)); };
      rings(-1);
      put(2, blob(px, py, 13, 1, 0.03, 0.02));
      put(3, disc(px, py, 13), (x, y) => 1.1 - Math.hypot(x - px + 6, y - py + 6) / 14);
      put(6, disc(px, py, 13.2), (x, y) => 0.75 * Math.max(0, (Math.hypot(x - px + 7, y - py + 7) - 15) / 8));
      rings(1);
      const mx = v.pick(96, 112, 105), my = v.pick(11, 18, 14);
      put(4, disc(mx, my, 8));
      put(0, and(disc(mx, my, 8), disc(mx + 4.5, my + 4, 8)), 0.62);
      put(5, disc(...on(46, 15, v.pick(2.4, 3, 2.75)), 4.2));
      put(3, disc(...on(31, 9.5, v.pick(-0.5, 0.2, -0.2)), 2.2));
    },
  },
};

/** The horizons: a scene at a section's foot. Index 0 is the clear page, so
 *  the page is the scene's sky; `ink` is painted from the page's text colour. */
export const HORIZONS = {
  hills: {
    //         (page)  coral      yellow     pink       blue       shade      mint       (ink) bud        bud
    palette: [null, "#FF6B5E", "#FFC93C", "#FF9EC4", "#3D6BFF", "#1E1B3A", "#58D6A8", null, "#FFC93C", "#FF9EC4"],
    ink: 7,
    /** The buds: colours the dissolve leaves whole, as it leaves the ink. */
    whole: [8, 9],
    draw(put, W, H, v) {
      const cols = [4, 2, 6, 1, 3], list = [];
      for (let k = 0, x = 0; x < W; k++) {
        const w = 34 + 26 * v.h(k, 3);
        list.push({ cx: x, top: H - 22 - 40 * v.h(k, 7), w, c: cols[k % cols.length], k });
        x += w * (0.55 + 0.5 * v.h(k, 11));
      }
      list.sort((a, b) => a.top - b.top);
      // every hill is drawn a tile to each side too, so the scene repeats with no seam
      for (const h of list) for (const dx of [-W, 0, W]) {
        const cx = h.cx + dx, f = hill(cx, h.top, h.w, 34, H);
        put(h.c, f);
        put(5, and(f, shape((x) => x > cx + 3)), (x) => Math.min(0.45, ((x - cx - 3) / h.w) * 0.55));
        if (v.h(h.k, 19) > 0.62) plant(put, cx - 4, h.top + 5, h.top - 17 - 9 * v.h(h.k, 23), 2.2, 7, h.c === 2 ? 9 : 8, 7);
      }
    },
  },
  dawn: {
    //         (page)  pink       yellow     sun        sea        mint       shade      deep sea
    palette: [null, "#FF8FA3", "#FFD166", "#FF5A36", "#4F52D9", "#5FE0BD", "#1E1B3A", "#3A3CB8"],
    ink: -1,
    draw(put, W, H, v) {
      const HZ = H - 30, sx = W * v.pick(0.3, 0.7, 0.62), f1 = v.pick(0, 6.28, 0.6), f2 = v.pick(0, 6.28, 2.6);
      const d = (x, y) => Math.hypot(x - sx, y - HZ), sky = rect(0, 0, W, HZ), edge = (x) => Math.min(1, x / 40, (W - x) / 40);
      put(1, and(sky, disc(sx, HZ, 94)), (x, y) => 0.8 * Math.max(0, 1 - (d(x, y) - 30) / 62) ** 1.4);
      put(2, and(sky, disc(sx, HZ, 52)), (x, y) => 1.05 * Math.max(0, 1 - (d(x, y) - 28) / 22));
      const far = (x) => (10 + 9 * Math.sin(x / 15 + f1) + 5 * Math.sin(x / 6.1 + 2)) * Math.min(1, Math.max(0, (sx - 46 - x) / 30)) * edge(x);
      const near = (x) => (8 + 7 * Math.sin(x / 12 + f2) + 3 * Math.sin(x / 4.7)) * Math.min(1, Math.max(0, (x - sx - 44) / 26)) * edge(x);
      const range = and(sky, shape((x, y) => y >= HZ - far(x)));
      put(5, range);
      put(6, range, (x) => 0.32 * Math.max(0, Math.cos(x / 15 + f1)));
      put(7, and(sky, shape((x, y) => y >= HZ - near(x))));
      put(3, and(disc(sx, HZ, 28), sky));
      sea(put, W, H, HZ, 4, 7);
      put(3, shape((x, y) => Math.floor((y - HZ) / 2) % 2 === 1 && Math.abs(x - sx - 2.5 * Math.sin(y * 0.55)) < 29 - (y - HZ) * 0.9, [0, HZ + 2, W, H]), (x, y) => 1.15 - (y - HZ) / 30);
      wavelets(put, 1, W, H, HZ, v, (x) => Math.abs(x - sx) < 34 || edge(x) < 1);
    },
    /** The scene with nothing on it: what continues past the picture's sides. */
    strip(put, W, H) { sea(put, W, H, H - 30, 4, 7); },
  },
};

/**
 * A seed from an attribute value: a whole number is itself, any other text
 * is hashed to one, and nothing (null, empty) is 0, the canonical picture.
 * @param {string|number|null|undefined} value @returns {number} a uint32
 */
export function seedOf(value) {
  if (value === null || value === undefined) return 0;
  const text = String(value).trim();
  if (text === "") return 0;
  if (/^\d+$/.test(text)) return Number(text) >>> 0;
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619);
  return (h >>> 0) || 1;
}

/**
 * One poster, POSTER_COLS × POSTER_ROWS. Seed 0 is the picture components.css
 * ships; another seed moves the scene's parts and may mirror it.
 * @param {string} name a key of POSTERS @param {number} [seed]
 * @param {boolean} [clip] false tests every cell of every shape: slower, the same picture
 */
export function renderPoster(name, seed = 0, clip = true) {
  // The first draw decides the mirror: a change in the order of the draws
  // changes every seeded poster a site already shows.
  const scene = POSTERS[name], v = vary(seed >>> 0), mirror = v.pick(0, 1, 0) >= 0.5;
  const { cells, put } = sheet(POSTER_COLS, POSTER_ROWS, clip);
  scene.draw(put, POSTER_COLS, POSTER_ROWS, v);
  if (mirror) for (let j = 0; j < POSTER_ROWS; j++) cells.subarray(j * POSTER_COLS, (j + 1) * POSTER_COLS).reverse();
  return { cols: POSTER_COLS, rows: POSTER_ROWS, cells, palette: scene.palette, ink: -1 };
}

/**
 * One horizon, `cols` × HORIZON_ROWS, dissolving into the page over its top
 * rows. Its left edge continues its right one, so it can repeat.
 * @param {string} name a key of HORIZONS @param {number} cols @param {number} [seed]
 * @param {boolean} [clip] false tests every cell of every shape: slower, the same picture
 */
export function renderHorizon(name, cols, seed = 0, clip = true) {
  const scene = HORIZONS[name], { cells, put } = sheet(cols, HORIZON_ROWS, clip);
  scene.draw(put, cols, HORIZON_ROWS, vary(seed >>> 0));
  // The dissolve: the colour thins toward the top through the matrix. A plant
  // on a hilltop (the ink and its bud) stays whole, or it would read as
  // stray cells.
  const whole = new Set([scene.ink, ...(scene.whole ?? [])]);
  for (let j = 0; j < HORIZON_FADE; j++) for (let i = 0; i < cols; i++) {
    if (!whole.has(cells[j * cols + i]) && 1.05 - ((j + 0.5) / HORIZON_FADE) ** 1.6 > bayerAt(i, j)) cells[j * cols + i] = 0;
  }
  return { cols, rows: HORIZON_ROWS, cells, palette: scene.palette, ink: scene.ink };
}

/**
 * The plain strip a horizon continues with past its picture's sides, 8 cells
 * wide (one Bayer period), or null when the scene repeats as a whole.
 * @param {string} name a key of HORIZONS
 */
export function renderHorizonStrip(name) {
  const scene = HORIZONS[name];
  if (!scene.strip) return null;
  const { cells, put } = sheet(8, HORIZON_ROWS);
  scene.strip(put, 8, HORIZON_ROWS);
  return { cols: 8, rows: HORIZON_ROWS, cells, palette: scene.palette, ink: -1 };
}

/**
 * A picture as RGBA bytes, one pixel per cell. `layer` "colour" paints the
 * palette (clear and ink cells transparent); "ink" paints the ink cells
 * opaque black, for a mask.
 * @param {{cols:number, rows:number, cells:Uint8Array, palette:(string|null)[], ink:number}} picture
 * @param {"colour"|"ink"} [layer] @returns {Uint8ClampedArray}
 */
export function toRgba(picture, layer = "colour") {
  const { cells, palette, ink } = picture, out = new Uint8ClampedArray(cells.length * 4);
  const rgb = palette.map((h) => (h ? [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)) : null));
  for (let k = 0; k < cells.length; k++) {
    const c = cells[k];
    if (layer === "ink") { if (c === ink) out[k * 4 + 3] = 255; continue; }
    if (c === ink || !rgb[c]) continue;
    out.set(rgb[c], k * 4);
    out[k * 4 + 3] = 255;
  }
  return out;
}

/* ══ WATERCOLOR — organic, grainy washes for backgrounds & cards (0.47) ═════
   Pure procedural cold-press watercolor: domain-warped wet-on-wet pigment
   pools, drying capillary tide-lines along the outer edge, translucent multi-
   glaze mixing, and fine mineral paper-tooth granulation. Deterministic from
   seed; works with either the active product's [accent, depth] pair or one of
   the curated artist palettes below. */

const smoothstep = (e0, e1, x) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

function vnoise(x, y, sx, sy) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix + sx, iy + sy);
  const b = hash(ix + 1 + sx, iy + sy);
  const c = hash(ix + sx, iy + 1 + sy);
  const d = hash(ix + 1 + sx, iy + 1 + sy);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x, y, sx, sy) {
  const rx = x * 1.62 - y * 1.22 + 11.7;
  const ry = x * 1.22 + y * 1.62 - 7.3;
  return (
    0.64 * vnoise(x, y, sx, sy) +
    0.36 * vnoise(rx, ry, sx, sy)
  );
}

function fbm3(x, y, sx, sy) {
  const r1x = x * 1.62 - y * 1.22 + 11.7;
  const r1y = x * 1.22 + y * 1.62 - 7.3;
  const r2x = r1x * 1.62 - r1y * 1.22 - 5.1;
  const r2y = r1x * 1.22 + r1y * 1.62 + 19.4;
  return (
    0.54 * vnoise(x, y, sx, sy) +
    0.30 * vnoise(r1x, r1y, sx, sy) +
    0.16 * vnoise(r2x, r2y, sx, sy)
  );
}

const hexToRgb01 = (hex) => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];

/** Curated artist watercolor triads (used with .sl-art-wash--<palette>). */
export const WATERCOLOR_PALETTES = {
  solaris:   ["#F59E2D", "#1E9CA8", "#D95642"],
  botanical: ["#2F8F6B", "#DCA032", "#475BA8"],
  mineral:   ["#4A66E0", "#D64E8A", "#2EA89E"],
};

/** Four watercolor compositions: bloom (default), canopy, tide, mist.
 *  Each returns an array of pigment washes: `{ cx, cy, rx, ry, rot, col, alpha, edge }`. */
export const WATERCOLOR_SCENES = {
  bloom: (v) => [
    { cx: v.pick(0.06, 0.22, 0.14), cy: v.pick(0.08, 0.28, 0.16), rx: v.pick(0.34, 0.48, 0.42), ry: v.pick(0.38, 0.54, 0.46), rot: v.pick(-0.45, 0.35, -0.18), col: 0, alpha: 0.78, edge: 0.58 },
    { cx: v.pick(0.76, 0.94, 0.85), cy: v.pick(0.68, 0.92, 0.80), rx: v.pick(0.38, 0.52, 0.45), ry: v.pick(0.40, 0.54, 0.48), rot: v.pick(-0.35, 0.45, 0.22), col: 1, alpha: 0.76, edge: 0.60 },
    { cx: v.pick(0.36, 0.56, 0.46), cy: v.pick(0.24, 0.48, 0.34), rx: v.pick(0.24, 0.36, 0.30), ry: v.pick(0.26, 0.38, 0.32), rot: v.pick(-0.6, 0.6, 0.14), col: 2, alpha: 0.54, edge: 0.52 },
    { cx: v.pick(0.66, 0.88, 0.78), cy: v.pick(0.06, 0.24, 0.14), rx: v.pick(0.22, 0.34, 0.28), ry: v.pick(0.24, 0.36, 0.30), rot: v.pick(-0.5, 0.5, -0.28), col: 0, alpha: 0.46, edge: 0.48 },
  ],
  canopy: (v) => [
    { cx: v.pick(0.14, 0.30, 0.22), cy: v.pick(-0.04, 0.10, 0.04), rx: v.pick(0.40, 0.54, 0.48), ry: v.pick(0.32, 0.46, 0.40), rot: v.pick(-0.22, 0.18, -0.06), col: 0, alpha: 0.80, edge: 0.58 },
    { cx: v.pick(0.70, 0.88, 0.78), cy: v.pick(-0.02, 0.12, 0.06), rx: v.pick(0.38, 0.52, 0.46), ry: v.pick(0.32, 0.44, 0.38), rot: v.pick(-0.18, 0.22, 0.08), col: 1, alpha: 0.78, edge: 0.56 },
    { cx: v.pick(0.42, 0.58, 0.50), cy: v.pick(0.08, 0.22, 0.14), rx: v.pick(0.28, 0.42, 0.36), ry: v.pick(0.24, 0.36, 0.30), rot: v.pick(-0.3, 0.3, 0.04), col: 2, alpha: 0.54, edge: 0.50 },
  ],
  tide: (v) => [
    { cx: v.pick(0.20, 0.38, 0.28), cy: v.pick(0.80, 0.96, 0.88), rx: v.pick(0.50, 0.68, 0.60), ry: v.pick(0.24, 0.36, 0.30), rot: v.pick(-0.12, 0.12, -0.04), col: 1, alpha: 0.80, edge: 0.64 },
    { cx: v.pick(0.62, 0.82, 0.74), cy: v.pick(0.82, 0.98, 0.90), rx: v.pick(0.48, 0.66, 0.58), ry: v.pick(0.22, 0.34, 0.28), rot: v.pick(-0.12, 0.12, 0.05), col: 0, alpha: 0.76, edge: 0.62 },
    { cx: v.pick(0.42, 0.58, 0.50), cy: v.pick(0.64, 0.78, 0.70), rx: v.pick(0.38, 0.54, 0.46), ry: v.pick(0.18, 0.28, 0.22), rot: v.pick(-0.1, 0.1, 0.02), col: 2, alpha: 0.52, edge: 0.54 },
  ],
  mist: (v) => [
    { cx: v.pick(0.12, 0.32, 0.20), cy: v.pick(0.20, 0.46, 0.32), rx: v.pick(0.44, 0.62, 0.54), ry: v.pick(0.42, 0.60, 0.52), rot: v.pick(-0.4, 0.4, 0.1), col: 0, alpha: 0.56, edge: 0.40 },
    { cx: v.pick(0.68, 0.88, 0.80), cy: v.pick(0.48, 0.74, 0.62), rx: v.pick(0.46, 0.64, 0.56), ry: v.pick(0.44, 0.62, 0.54), rot: v.pick(-0.4, 0.4, -0.15), col: 1, alpha: 0.54, edge: 0.40 },
    { cx: v.pick(0.40, 0.60, 0.48), cy: v.pick(0.56, 0.80, 0.68), rx: v.pick(0.36, 0.52, 0.44), ry: v.pick(0.34, 0.50, 0.42), rot: v.pick(-0.5, 0.5, 0.2), col: 2, alpha: 0.44, edge: 0.36 },
  ],
};

/**
 * Renders one organic, grainy watercolor wash as RGBA bytes (`width × height`).
 * @param {keyof typeof WATERCOLOR_SCENES} name
 * @param {number} width
 * @param {number} height
 * @param {number} [seed]
 * @param {{ colors?: [number,number,number][], palette?: keyof typeof WATERCOLOR_PALETTES, dark?: boolean, strength?: number }} [opts]
 * @returns {{ width: number, height: number, data: Uint8ClampedArray }}
 */
export function renderWatercolor(name = "bloom", width = 320, height = 200, seed = 0, opts = {}) {
  const sceneFn = WATERCOLOR_SCENES[name] ?? WATERCOLOR_SCENES.bloom;
  const s = seed >>> 0;
  const v = vary(s);
  const dark = Boolean(opts.dark);
  const strength = opts.strength ?? (dark ? 0.50 : 0.46);

  // Build a 3-colour pigment triad: either curated palette, or product [A, B]
  // plus a soft harmonic bridge pigment between them.
  let triad;
  if (opts.palette && WATERCOLOR_PALETTES[opts.palette]) {
    triad = WATERCOLOR_PALETTES[opts.palette].map(hexToRgb01);
  } else if (Array.isArray(opts.colors) && opts.colors.length >= 2) {
    const a = opts.colors[0], b = opts.colors[1];
    const c = opts.colors[2] ?? [
      Math.min(1, a[0] * 0.52 + b[0] * 0.48 + 0.08),
      Math.min(1, a[1] * 0.48 + b[1] * 0.52 + 0.05),
      Math.min(1, a[2] * 0.46 + b[2] * 0.54 + 0.08),
    ];
    triad = [a, b, c];
  } else {
    triad = WATERCOLOR_PALETTES.solaris.map(hexToRgb01);
  }

  const washes = sceneFn(v).map((w, idx) => ({
    ...w,
    cos: Math.cos(w.rot),
    sin: Math.sin(w.rot),
    invRx: 1 / w.rx,
    invRy: 1 / w.ry,
    rgb: triad[w.col % triad.length],
    sx: s * 37 + idx * 101 + 17,
    sy: s * 53 + idx * 149 + 29,
  }));

  const data = new Uint8ClampedArray(width * height * 4);
  const invW = 1 / Math.max(width - 1, 1);
  const invH = 1 / Math.max(height - 1, 1);
  const gs = s * 97 + 13;

  for (let j = 0; j < height; j++) {
    const py = j * invH;
    const wy3 = py * 3.2;
    for (let i = 0; i < width; i++) {
      const px = i * invW;

      // Smooth organic paper-wash drift + soft wet fiber modulation (no color grain)
      const wetFlow = fbm2(px * 4.2, py * 4.2, gs, gs + 41);

      // Shared organic domain warp so washes bleed smoothly across the damp sheet
      const wx = (fbm3(px * 3.2, wy3, gs + 7, gs + 13) - 0.5) * 0.28;
      const wy = (fbm3(px * 3.2 + 4.7, wy3 - 2.9, gs + 19, gs + 31) - 0.5) * 0.28;
      const wpx = px + wx, wpy = py + wy;

      let r = 0, g = 0, b = 0, accA = 0;

      for (let wIdx = 0; wIdx < washes.length; wIdx++) {
        const w = washes[wIdx];
        const dx = wpx - w.cx;
        const dy = wpy - w.cy;
        const lx = (dx * w.cos + dy * w.sin) * w.invRx;
        const ly = (-dx * w.sin + dy * w.cos) * w.invRy;
        const dist2 = lx * lx + ly * ly;
        if (dist2 > 1.85) continue;
        const dist = Math.sqrt(dist2);

        // Smooth organic scalloped contour (fluid brush bloom, never pixelated or sandy)
        const edgeN = (fbm2(px * 4.6 + wIdx * 2.3, py * 4.6 - wIdx * 1.9, w.sx, w.sy) - 0.5) * 0.50;
        const d = dist + edgeN;
        if (d > 1.04) continue;

        // Luminous translucent watercolor body: silky center + smooth wet pooling
        const body = smoothstep(1.02, 0.16, d);
        const hollow = 0.76 + 0.24 * smoothstep(0.08, 0.74, d);
        const pool = 0.72 + 0.42 * vnoise(px * 4.8 - wIdx * 1.3, py * 4.8 + wIdx * 2.7, w.sx + 5, w.sy + 11);

        // Delicate, smooth intermittent capillary drying edge (soft tide-line)
        const rimDelta = (d - 0.84) / 0.10;
        const rimMask = smoothstep(0.26, 0.80, vnoise(px * 2.4 + wIdx * 1.7, py * 2.4 - wIdx * 1.1, w.sx + 23, w.sy + 41));
        const rim = Math.exp(-(rimDelta * rimDelta)) * w.edge * 0.72 * rimMask * (0.75 + 0.40 * wetFlow);

        const localA = Math.min(1, (body * hollow * pool * 0.82 + rim) * w.alpha * strength);
        if (localA <= 0.002) continue;

        // Subtle wet-on-dry edge richness along the drying rim (pure smooth colour)
        const deepen = dark ? 1 + rim * 0.24 : 1 - rim * 0.20;
        const cr = Math.min(1, Math.max(0, w.rgb[0] * deepen));
        const cg = Math.min(1, Math.max(0, w.rgb[1] * deepen));
        const cb = Math.min(1, Math.max(0, w.rgb[2] * deepen));

        // Translucent luminous glaze compositing (keeps overlapping watercolors pure & clean)
        if (accA > 0.01 && !dark) {
          const blend = localA * (1 - accA * 0.28);
          const mr = r * (0.66 + 0.34 * cr);
          const mg = g * (0.66 + 0.34 * cg);
          const mb = b * (0.66 + 0.34 * cb);
          const na = accA + blend * (1 - accA);
          let nr = (mr * accA + cr * blend) / Math.max(na, 1e-4);
          let ng = (mg * accA + cg * blend) / Math.max(na, 1e-4);
          let nb = (mb * accA + cb * blend) / Math.max(na, 1e-4);
          const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
          r = Math.min(1, Math.max(0, lum + (nr - lum) * 1.18));
          g = Math.min(1, Math.max(0, lum + (ng - lum) * 1.18));
          b = Math.min(1, Math.max(0, lum + (nb - lum) * 1.18));
          accA = na;
        } else {
          const outA = localA + accA * (1 - localA);
          r = (cr * localA + r * accA * (1 - localA)) / Math.max(outA, 1e-4);
          g = (cg * localA + g * accA * (1 - localA)) / Math.max(outA, 1e-4);
          b = (cb * localA + b * accA * (1 - localA)) / Math.max(outA, 1e-4);
          accA = outA;
        }
      }

      if (accA <= 0.003) continue;

      const k = (j * width + i) * 4;
      data[k]     = Math.max(0, Math.min(255, Math.round(r * 255)));
      data[k + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      data[k + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      data[k + 3] = Math.max(0, Math.min(255, Math.round(Math.min(1, accA) * 255)));
    }
  }

  return { width, height, data };
}

/**
 * Renders a crisp, tileable monochrome noise texture (`size × size`) used as
 * a subtle tactile grain finish over clean watercolor washes (never shifts hue).
 * @param {number} [size]
 * @param {number} [seed]
 * @param {boolean} [dark]
 * @returns {{ width: number, height: number, data: Uint8ClampedArray }}
 */
export function renderGrain(size = 128, seed = 1, dark = true) {
  const s = seed >>> 0;
  const data = new Uint8ClampedArray(size * size * 4);
  const peak = dark ? 15 : 13; // ~5–6% max alpha for a whisper-subtle tactile noise finish
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const n = hash(i + s * 31, j + s * 59);
      const bright = n >= 0.5;
      const mag = Math.abs(n - 0.5) * 2; // 0..1
      const v = bright ? 255 : 0;
      const k = (j * size + i) * 4;
      data[k]     = v;
      data[k + 1] = v;
      data[k + 2] = v;
      data[k + 3] = Math.round(mag * peak);
    }
  }
  return { width: size, height: size, data };
}

/* ── mixed-media watercolor-blended posters (0.47) ──────────────────────────
   Choreographs smooth organic wet-on-wet watercolor atmospheres to the exact
   seeded geometry of each poster (sun, clouds, blobs, hills, planet), then
   prints the crisp 2px pixel-risograph illustration into the wet wash. */

const POSTER_ATMOSPHERE = {
  dawn: (v) => {
    const sx = v.pick(36, 58, 44) / POSTER_COLS;
    return {
      dark: false,
      paper: "#FCF2E4",
      softInk: new Set([1, 2]), // sky dither melts organically into the sunrise wash
      washes: [
        { cx: sx,        cy: 0.54, rx: 0.44, ry: 0.48, rot: -0.10, rgb: hexToRgb01("#FFB547"), alpha: 0.68, edge: 0.48 },
        { cx: sx + 0.22, cy: 0.30, rx: 0.50, ry: 0.42, rot:  0.18, rgb: hexToRgb01("#FF749A"), alpha: 0.62, edge: 0.46 },
        { cx: 0.84,      cy: 0.16, rx: 0.46, ry: 0.38, rot: -0.22, rgb: hexToRgb01("#5C6BFF"), alpha: 0.48, edge: 0.42 },
        { cx: 0.78,      cy: 0.56, rx: 0.42, ry: 0.30, rot:  0.10, rgb: hexToRgb01("#4ED8B4"), alpha: 0.42, edge: 0.38 },
        { cx: 0.14,      cy: 0.18, rx: 0.36, ry: 0.32, rot:  0.25, rgb: hexToRgb01("#FF9D6C"), alpha: 0.44, edge: 0.36 },
      ],
      veil: { cx: sx, cy: 0.62, rx: 0.42, ry: 0.34, rgb: hexToRgb01("#FFD166"), alpha: 0.16 },
    };
  },
  overprint: (v) => {
    const mx = v.pick(40, 52, 46) / POSTER_COLS, my = v.pick(36, 44, 40) / POSTER_ROWS;
    const bx = v.pick(72, 84, 78) / POSTER_COLS, by = v.pick(38, 46, 43) / POSTER_ROWS;
    return {
      dark: false,
      paper: "#F2EDFF",
      softInk: new Set([]),
      inkAlpha: 0.84,
      washes: [
        { cx: mx - 0.04, cy: my + 0.02, rx: 0.38, ry: 0.48, rot: -0.24, rgb: hexToRgb01("#FF4D94"), alpha: 0.60, edge: 0.58 },
        { cx: bx + 0.08, cy: by + 0.04, rx: 0.42, ry: 0.48, rot:  0.22, rgb: hexToRgb01("#3584FF"), alpha: 0.58, edge: 0.58 },
        { cx: mx - 0.14, cy: my - 0.24, rx: 0.30, ry: 0.34, rot:  0.15, rgb: hexToRgb01("#FFC83D"), alpha: 0.62, edge: 0.50 },
        { cx: bx + 0.16, cy: by - 0.30, rx: 0.28, ry: 0.30, rot: -0.18, rgb: hexToRgb01("#32C77A"), alpha: 0.46, edge: 0.46 },
        { cx: (mx + bx) * 0.5, cy: 0.78, rx: 0.34, ry: 0.28, rot: 0.08, rgb: hexToRgb01("#8B5CF6"), alpha: 0.40, edge: 0.44 },
      ],
      veil: { cx: (mx + bx) * 0.5, cy: (my + by) * 0.5, rx: 0.46, ry: 0.46, rgb: hexToRgb01("#FF85B8"), alpha: 0.09 },
    };
  },
  hills: (v) => {
    const ux = v.pick(72, 96, 84) / POSTER_COLS, uy = v.pick(22, 32, 27) / POSTER_ROWS;
    return {
      dark: false,
      paper: "#E5F6EE",
      softInk: new Set([]),
      inkAlpha: 0.86,
      washes: [
        { cx: ux,        cy: uy + 0.04, rx: 0.46, ry: 0.46, rot:  0.12, rgb: hexToRgb01("#FFC845"), alpha: 0.62, edge: 0.46 },
        { cx: ux - 0.36, cy: 0.22,      rx: 0.46, ry: 0.38, rot: -0.18, rgb: hexToRgb01("#FF8EB8"), alpha: 0.54, edge: 0.46 },
        { cx: 0.16,      cy: 0.34,      rx: 0.42, ry: 0.40, rot:  0.22, rgb: hexToRgb01("#42CFA0"), alpha: 0.50, edge: 0.48 },
        { cx: 0.86,      cy: 0.46,      rx: 0.40, ry: 0.38, rot: -0.14, rgb: hexToRgb01("#4B7BFF"), alpha: 0.46, edge: 0.44 },
        { cx: 0.22,      cy: 0.82,      rx: 0.44, ry: 0.34, rot:  0.08, rgb: hexToRgb01("#FF7262"), alpha: 0.44, edge: 0.42 },
      ],
      veil: { cx: ux, cy: uy, rx: 0.44, ry: 0.40, rgb: hexToRgb01("#FFE082"), alpha: 0.15 },
    };
  },
  orbit: (v) => {
    const px = v.pick(46, 72, 54) / POSTER_COLS, py = v.pick(36, 44, 40) / POSTER_ROWS;
    const phi = v.pick(-0.45, -0.15, -0.32);
    return {
      dark: true,
      paper: "#141236",
      softInk: new Set([6]), // dithered dark nebula merges smoothly into the watercolor cosmos
      inkAlpha: 0.94,
      washes: [
        { cx: px + 0.22, cy: py - 0.18, rx: 0.56, ry: 0.36, rot: phi,        rgb: hexToRgb01("#7E5BFF"), alpha: 0.72, edge: 0.48 },
        { cx: px - 0.20, cy: py + 0.22, rx: 0.52, ry: 0.36, rot: phi + 0.12, rgb: hexToRgb01("#FF5CA8"), alpha: 0.62, edge: 0.48 },
        { cx: 0.84,      cy: 0.22,      rx: 0.42, ry: 0.36, rot: -0.25,      rgb: hexToRgb01("#3CE6B8"), alpha: 0.54, edge: 0.44 },
        { cx: px,        cy: py,        rx: 0.34, ry: 0.34, rot: phi,        rgb: hexToRgb01("#FF9D47"), alpha: 0.48, edge: 0.36 },
        { cx: 0.18,      cy: 0.18,      rx: 0.38, ry: 0.34, rot:  0.30,      rgb: hexToRgb01("#4268FF"), alpha: 0.50, edge: 0.40 },
      ],
      veil: { cx: px, cy: py, rx: 0.38, ry: 0.34, rgb: hexToRgb01("#FFB86C"), alpha: 0.14 },
    };
  },
};

/**
 * Renders a mixed-media poster blending smooth, scene-choreographed organic
 * watercolor atmosphere with the crisp pixel-risograph illustration.
 * Output is `(126 * scale) × (78 * scale)` straight RGBA bytes (default 378 × 234).
 * @param {keyof typeof POSTERS} name
 * @param {number} [seed]
 * @param {number} [scale]
 * @returns {{ width: number, height: number, data: Uint8ClampedArray }}
 */
export function renderPosterWatercolor(name = "dawn", seed = 0, scale = 3) {
  const key = POSTERS[name] ? name : "dawn";
  const s = seed >>> 0;
  const sc = Math.max(1, Math.round(scale));
  const width = POSTER_COLS * sc, height = POSTER_ROWS * sc;
  const v = vary(s);
  const mirror = v.pick(0, 1, 0) >= 0.5;
  const pic = renderPoster(key, s);
  const atmo = POSTER_ATMOSPHERE[key](v);
  const paperRgb = hexToRgb01(atmo.paper);
  const palRgb = pic.palette.map((h) => (h ? hexToRgb01(h) : null));
  const dark = atmo.dark;
  const baseInkA = atmo.inkAlpha ?? 0.90;
  const strength = dark ? 0.68 : 0.66;

  const washes = atmo.washes.map((w, idx) => {
    const rot = mirror ? -w.rot : w.rot;
    return {
      ...w,
      cx: mirror ? 1 - w.cx : w.cx,
      rot,
      cos: Math.cos(rot),
      sin: Math.sin(rot),
      invRx: 1 / w.rx,
      invRy: 1 / w.ry,
      sx: s * 41 + idx * 107 + 23,
      sy: s * 59 + idx * 157 + 37,
    };
  });
  const veil = atmo.veil ? { ...atmo.veil, cx: mirror ? 1 - atmo.veil.cx : atmo.veil.cx } : null;

  const data = new Uint8ClampedArray(width * height * 4);
  const invW = 1 / Math.max(width - 1, 1);
  const invH = 1 / Math.max(height - 1, 1);
  const gs = s * 89 + 19;

  for (let j = 0; j < height; j++) {
    const py = j * invH;
    const wy3 = py * 3.1;
    const rowCell = Math.floor(j / sc) * POSTER_COLS;
    for (let i = 0; i < width; i++) {
      const px = i * invW;

      // 1. Smooth wet-on-wet watercolor atmosphere over archival cotton paper
      const wetFlow = fbm2(px * 4.0, py * 4.0, gs, gs + 41);
      const wx = (fbm3(px * 3.1, wy3, gs + 7, gs + 13) - 0.5) * 0.26;
      const wy = (fbm3(px * 3.1 + 4.7, wy3 - 2.9, gs + 19, gs + 31) - 0.5) * 0.26;
      const wpx = px + wx, wpy = py + wy;

      let wr = 0, wg = 0, wb = 0, accA = 0;
      for (let wIdx = 0; wIdx < washes.length; wIdx++) {
        const w = washes[wIdx];
        const dx = wpx - w.cx, dy = wpy - w.cy;
        const lx = (dx * w.cos + dy * w.sin) * w.invRx;
        const ly = (-dx * w.sin + dy * w.cos) * w.invRy;
        const dist2 = lx * lx + ly * ly;
        if (dist2 > 1.85) continue;
        const dist = Math.sqrt(dist2);

        const edgeN = (fbm2(px * 4.4 + wIdx * 2.1, py * 4.4 - wIdx * 1.7, w.sx, w.sy) - 0.5) * 0.46;
        const d = dist + edgeN;
        if (d > 1.04) continue;

        const body = smoothstep(1.02, 0.16, d);
        const hollow = 0.78 + 0.22 * smoothstep(0.08, 0.74, d);
        const pool = 0.72 + 0.40 * vnoise(px * 4.6 - wIdx * 1.3, py * 4.6 + wIdx * 2.7, w.sx + 5, w.sy + 11);
        const rimDelta = (d - 0.84) / 0.10;
        const rimMask = smoothstep(0.24, 0.78, vnoise(px * 2.4 + wIdx * 1.7, py * 2.4 - wIdx * 1.1, w.sx + 23, w.sy + 41));
        const rim = Math.exp(-(rimDelta * rimDelta)) * w.edge * 0.70 * rimMask * (0.76 + 0.38 * wetFlow);

        const localA = Math.min(1, (body * hollow * pool * 0.82 + rim) * w.alpha * strength);
        if (localA <= 0.002) continue;

        const deepen = dark ? 1 + rim * 0.24 : 1 - rim * 0.18;
        const cr = Math.min(1, Math.max(0, w.rgb[0] * deepen));
        const cg = Math.min(1, Math.max(0, w.rgb[1] * deepen));
        const cb = Math.min(1, Math.max(0, w.rgb[2] * deepen));

        if (accA > 0.01 && !dark) {
          const blend = localA * (1 - accA * 0.26);
          const mr = wr * (0.68 + 0.32 * cr);
          const mg = wg * (0.68 + 0.32 * cg);
          const mb = wb * (0.68 + 0.32 * cb);
          const na = accA + blend * (1 - accA);
          let nr = (mr * accA + cr * blend) / Math.max(na, 1e-4);
          let ng = (mg * accA + cg * blend) / Math.max(na, 1e-4);
          let nb = (mb * accA + cb * blend) / Math.max(na, 1e-4);
          const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
          wr = Math.min(1, Math.max(0, lum + (nr - lum) * 1.16));
          wg = Math.min(1, Math.max(0, lum + (ng - lum) * 1.16));
          wb = Math.min(1, Math.max(0, lum + (nb - lum) * 1.16));
          accA = na;
        } else {
          const outA = localA + accA * (1 - localA);
          wr = (cr * localA + wr * accA * (1 - localA)) / Math.max(outA, 1e-4);
          wg = (cg * localA + wg * accA * (1 - localA)) / Math.max(outA, 1e-4);
          wb = (cb * localA + wb * accA * (1 - localA)) / Math.max(outA, 1e-4);
          accA = outA;
        }
      }

      // Base painted sheet = archival paper + smooth watercolor wash
      let r = paperRgb[0] * (1 - accA) + wr * accA;
      let g = paperRgb[1] * (1 - accA) + wg * accA;
      let b = paperRgb[2] * (1 - accA) + wb * accA;

      // 2. Crisp pixel-risograph illustration printed into the wet watercolor wash
      const cell = pic.cells[rowCell + Math.floor(i / sc)];
      if (cell > 0 && palRgb[cell]) {
        const ink = palRgb[cell];
        const isSoft = atmo.softInk.has(cell);
        const ia = isSoft ? 0.36 : baseInkA;
        // Authentic risograph ink absorption: crisp ink with subtle multiply soak into wet paper
        if (!dark) {
          const soakedR = ink[0] * (0.86 + 0.14 * r);
          const soakedG = ink[1] * (0.86 + 0.14 * g);
          const soakedB = ink[2] * (0.86 + 0.14 * b);
          r = r * (1 - ia) + soakedR * ia;
          g = g * (1 - ia) + soakedG * ia;
          b = b * (1 - ia) + soakedB * ia;
        } else {
          r = r * (1 - ia) + ink[0] * ia;
          g = g * (1 - ia) + ink[1] * ia;
          b = b * (1 - ia) + ink[2] * ia;
        }
      }

      // 3. Soft unifying atmospheric light-veil so foreground & watercolor belong to one print
      if (veil) {
        const vd = Math.hypot((wpx - veil.cx) / veil.rx, (wpy - veil.cy) / veil.ry);
        if (vd < 1) {
          const va = smoothstep(1, 0, vd) * veil.alpha;
          if (dark) {
            r = Math.min(1, r + veil.rgb[0] * va * 0.7);
            g = Math.min(1, g + veil.rgb[1] * va * 0.7);
            b = Math.min(1, b + veil.rgb[2] * va * 0.7);
          } else {
            r = r * (1 - va) + veil.rgb[0] * va;
            g = g * (1 - va) + veil.rgb[1] * va;
            b = b * (1 - va) + veil.rgb[2] * va;
          }
        }
      }

      const k = (j * width + i) * 4;
      data[k]     = Math.max(0, Math.min(255, Math.round(r * 255)));
      data[k + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      data[k + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      data[k + 3] = 255;
    }
  }

  return { width, height, data };
}
