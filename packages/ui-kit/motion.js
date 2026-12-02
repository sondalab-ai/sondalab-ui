/* @sondalab/ui-kit — motion.js
   The kit's motion: the 2px dither dissolve (design elevation, 2026-11-27).
   An element enters or leaves through the 8x8 Bayer matrix of dither-core.js
   on the 2px CONTROL_CELL_PX: level k of 64 shows the cells whose threshold
   is below k/64, so the element fills in (or empties out) one cell of every
   tile at a time, while it moves a short way. Blur is never transition
   material, and nothing here fades opacity.

   One eased progress drives both the mask level and the move. Duration,
   curve and distance are read from the kit's tokens on every frame through
   getComputedStyle, so a theme or a reduced-motion change mid-flight is
   followed; nothing is copied into this file.

   The mask is ONE tile, 8x8 cells (16px), precomputed once for all 65
   levels as crispEdges SVG data URIs, repeated over the element with
   mask-clip: no-clip, so the element's shadow dissolves with it. The SVG
   draws its cells with no fill colour (opaque by default): the mask reads
   alpha only, and no colour literal lives here.

   The module is optional: every component works without it, with no motion.
   Under prefers-reduced-motion the element lands in its final state at once
   and no mask is applied. */

import { bayerAt, CONTROL_CELL_PX } from './dither-core.js';

/** Cells per tile side: the Bayer matrix is 8x8. */
export const TILE_CELLS = 8;

/** Mask levels above 0: level k shows k of the 64 cells of a tile. */
export const LEVELS = TILE_CELLS * TILE_CELLS;

const TILE_PX = TILE_CELLS * CONTROL_CELL_PX;

/**
 * The cells, as [column, row], that level `k` (0..64) shows on one tile:
 * exactly those where bayerAt(i, j) < k / 64.
 */
export function levelCells(k) {
  const out = [];
  for (let j = 0; j < TILE_CELLS; j++) {
    for (let i = 0; i < TILE_CELLS; i++) if (bayerAt(i, j) < k / LEVELS) out.push([i, j]);
  }
  return out;
}

function tileSvg(k) {
  const c = CONTROL_CELL_PX;
  const rects = levelCells(k).map(([i, j]) => `<rect x='${i * c}' y='${j * c}' width='${c}' height='${c}'/>`).join('');
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${TILE_PX}' height='${TILE_PX}' shape-rendering='crispEdges'>${rects}</svg>`;
}

/** The 65 mask tiles, level 0 (no cell) to 64 (every cell), as CSS url() values. */
export const MASKS = Object.freeze(
  Array.from({ length: LEVELS + 1 }, (_, k) => `url("data:image/svg+xml,${encodeURIComponent(tileSvg(k))}")`),
);

/* ── recipes ──────────────────────────────────────────────────────────────
   Each recipe names the tokens it reads. `axis` and `sign` place the hidden
   end of the move: +y is below the resting place (the element rises in and
   sinks out), -y above it (it drops in from its trigger). `follow` (the
   segmented control) makes the move follow `direction`: the old item leaves
   toward the new one and the new one arrives travelling the same way. */
const FAST = '--sl-motion-fast';
const MID = '--sl-motion-mid';
const SLOW = '--sl-motion-slow';
const ENTER = '--sl-motion-enter';
const EASE = '--sl-motion-ease';
const SM = '--sl-motion-shift-sm';
const MD = '--sl-motion-shift-md';
const STAGGER = '--sl-motion-stagger';

export const RECIPES = Object.freeze({
  dialog: Object.freeze({ in: [MID, ENTER], out: [MID, EASE], shift: MD, axis: 'y', sign: 1 }),
  toast: Object.freeze({ in: [MID, ENTER], out: [MID, EASE], shift: MD, axis: 'y', sign: 1 }),
  tooltip: Object.freeze({ in: [MID, ENTER], out: [FAST, EASE], shift: SM, axis: 'y', sign: 1 }),
  segmented: Object.freeze({ in: [MID, EASE], out: [MID, EASE], shift: SM, axis: 'x', sign: 1, follow: true }),
  disclosure: Object.freeze({ in: [MID, ENTER], out: [FAST, EASE], shift: SM, axis: 'y', sign: -1 }),
  skeleton: Object.freeze({ in: [SLOW, EASE], out: [SLOW, EASE], shift: SM, axis: 'y', sign: 1, stagger: STAGGER }),
});

/* ── token reading ────────────────────────────────────────────────────── */

function token(view, el, name) {
  const gcs = view.getComputedStyle || globalThis.getComputedStyle;
  if (typeof gcs !== 'function') return '';
  try {
    return String(gcs.call(view, el).getPropertyValue(name) || '').trim();
  } catch {
    return '';
  }
}

/** A CSS <time> or <length> in ms or px; anything unparsable is 0. */
function num(v) {
  const m = /^(-?[\d.]+)(ms|s|px)?$/.exec(v);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  if (!Number.isFinite(n)) return 0;
  return m[2] === 's' ? n * 1000 : n;
}

const KEYWORDS = {
  linear: null,
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
};

/** An easing function for a CSS cubic-bezier() or keyword; anything else is linear. */
function easing(v) {
  const m = /^cubic-bezier\(([^)]*)\)$/.exec(v);
  const p = m ? m[1].split(',').map((s) => parseFloat(s)) : KEYWORDS[v];
  if (!p || p.length !== 4 || p.some((n) => !Number.isFinite(n))) return (t) => t;
  return bezier(p[0], p[1], p[2], p[3]);
}

function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (u) => ((ax * u + bx) * u + cx) * u;
  const sy = (u) => ((ay * u + by) * u + cy) * u;
  const dx = (u) => (3 * ax * u + 2 * bx) * u + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let u = x;
    for (let n = 0; n < 8; n++) {
      const e = sx(u) - x;
      if (Math.abs(e) < 1e-6) return sy(u);
      const d = dx(u);
      if (Math.abs(d) < 1e-6) break;
      u -= e / d;
    }
    let lo = 0, hi = 1;
    u = x;
    for (let n = 0; n < 30; n++) {
      const e = sx(u) - x;
      if (Math.abs(e) < 1e-6) break;
      if (e > 0) hi = u; else lo = u;
      u = (lo + hi) / 2;
    }
    return sy(u);
  };
}

/* ── the runtime ──────────────────────────────────────────────────────── */

/** The inline style properties the dissolve writes, restored when it ends. */
const PROPS = [
  'maskImage', 'webkitMaskImage', 'maskSize', 'webkitMaskSize', 'maskRepeat', 'webkitMaskRepeat',
  'maskClip', 'webkitMaskClip', 'translate', 'transition',
];

const running = new WeakMap();

function reducedMotion(view) {
  const mm = view.matchMedia || globalThis.matchMedia;
  if (typeof mm !== 'function') return false;
  try {
    return !!mm.call(view, '(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function run(el, name, phase, opts = {}) {
  const recipe = RECIPES[name];
  if (!recipe) return Promise.reject(new TypeError(`motion.js: unknown recipe "${name}"`));
  if (!el || !el.style) return Promise.reject(new TypeError('motion.js: an element is required'));

  running.get(el)?.cancel();

  const view = el.ownerDocument?.defaultView || globalThis;
  const raf = view.requestAnimationFrame || globalThis.requestAnimationFrame;
  const caf = view.cancelAnimationFrame || globalThis.cancelAnimationFrame;
  const [durVar, easeVar] = recipe[phase];
  // No duration (kit CSS absent, or a zeroed token) lands at once, like reduced
  // motion, before any mask is applied, so the element never blinks blank.
  if (reducedMotion(view) || el.isConnected === false || typeof raf !== 'function' || !(num(token(view, el, durVar)) > 0)) {
    return Promise.resolve(true);
  }

  const style = el.style;
  const saved = PROPS.map((p) => [p, style[p]]);
  const restore = () => {
    for (const [p, v] of saved) style[p] = v == null ? '' : v;
  };

  const dir = recipe.follow ? (Number(opts.direction) < 0 ? -1 : 1) : 1;
  // The hidden end of the move: where the element starts (in) or ends (out).
  const hiddenSign = recipe.sign * dir * (recipe.follow && phase === 'in' ? -1 : 1);
  const delay = recipe.stagger ? Math.max(0, Number(opts.index) || 0) * num(token(view, el, recipe.stagger)) : 0;

  let level = -1;
  const apply = (eased) => {
    // A curve that overshoots (a consumer's spring) must not index past the 65 masks.
    const shown = Math.min(1, Math.max(0, phase === 'in' ? eased : 1 - eased));
    const k = Math.round(shown * LEVELS);
    if (k !== level) {
      level = k;
      style.maskImage = MASKS[k];
      style.webkitMaskImage = MASKS[k];
    }
    const off = (1 - shown) * hiddenSign * num(token(view, el, recipe.shift));
    style.translate = recipe.axis === 'x' ? `${off}px 0` : `0 ${off}px`;
  };

  // The kit's own CSS transitions (the dialog's and toast's opacity and
  // translate) would restart on every inline write and fade under the mask;
  // the dissolve owns the element while it runs.
  style.transition = 'none';
  const tile = `${TILE_PX}px ${TILE_PX}px`;
  style.maskSize = tile;
  style.webkitMaskSize = tile;
  style.maskRepeat = 'repeat';
  style.webkitMaskRepeat = 'repeat';
  style.maskClip = 'no-clip';
  style.webkitMaskClip = 'no-clip';
  apply(0);

  return new Promise((resolve) => {
    let frame = 0;
    let start = null;
    const finish = (done) => {
      if (running.get(el) === entry) running.delete(el);
      restore();
      resolve(done);
    };
    const entry = {
      cancel() {
        if (typeof caf === 'function') caf.call(view, frame);
        finish(false);
      },
    };
    running.set(el, entry);

    const tick = (ts) => {
      if (running.get(el) !== entry) return;
      if (el.isConnected === false || reducedMotion(view)) return finish(true);
      const now = Number.isFinite(ts) ? ts : (view.performance || globalThis.performance).now();
      if (start === null) start = now;
      const elapsed = now - start - delay;
      if (elapsed < 0) {
        frame = raf.call(view, tick);
        return;
      }
      const dur = num(token(view, el, durVar));
      const p = dur > 0 ? Math.min(1, elapsed / dur) : 1;
      if (p >= 1) return finish(true);
      apply(easing(token(view, el, easeVar))(p));
      frame = raf.call(view, tick);
    };
    frame = raf.call(view, tick);
  });
}

/**
 * Dissolve `el` in with a recipe. Resolves true when it has landed, false
 * when a later dissolveIn/dissolveOut on the same element cancelled it. Either
 * way no mask or move is left on the element.
 */
export function dissolveIn(el, recipe, opts) {
  return run(el, recipe, 'in', opts);
}

/**
 * Dissolve `el` out with a recipe. Resolves true at the end, false when
 * cancelled. The mask is removed when it resolves, so hide or remove the
 * element in the same task (straight after the await) to keep it from
 * showing again.
 */
export function dissolveOut(el, recipe, opts) {
  return run(el, recipe, 'out', opts);
}
