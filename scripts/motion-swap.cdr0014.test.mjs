import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as motion from '../packages/ui-kit/motion.js';

function env({ reduced = false, fast = '50ms' } = {}) {
  const tokens = {
    '--sl-motion-mid': '100ms',
    '--sl-motion-fast': fast,
    '--sl-motion-ease': 'linear',
    '--sl-motion-enter': 'linear',
    '--sl-motion-shift-sm': '4px',
    '--sl-motion-shift-md': '8px',
  };
  let queue = [];
  let id = 0;
  const view = {
    getComputedStyle: () => ({ getPropertyValue: (n) => tokens[n] ?? '' }),
    matchMedia: () => ({ matches: reduced }),
    requestAnimationFrame: (cb) => {
      queue.push([++id, cb]);
      return id;
    },
    cancelAnimationFrame: (h) => {
      queue = queue.filter(([i]) => i !== h);
    },
    performance: { now: () => 0 },
  };
  const doc = { defaultView: view };
  const step = (ts) => {
    const q = queue;
    queue = [];
    for (const [, cb] of q) cb(ts);
  };
  return { view, doc, step, pending: () => queue.length };
}

function makeEl(e) {
  const masks = [];
  const translates = [];
  const store = { maskImage: '', translate: '' };
  const style = {};
  Object.defineProperty(style, 'maskImage', {
    get: () => store.maskImage,
    set: (v) => { store.maskImage = v; masks.push(v); },
    enumerable: true,
  });
  Object.defineProperty(style, 'translate', {
    get: () => store.translate,
    set: (v) => { store.translate = v; translates.push(v); },
    enumerable: true,
  });
  return { ownerDocument: e.doc, isConnected: true, style, masks, translates };
}

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

/** Step the frame clock from `from` in 25ms strides until the promise settles. */
async function drive(e, promise, from = 0) {
  let settled = false;
  promise.then(() => { settled = true; }, () => { settled = true; });
  let ts = from;
  for (let n = 0; n < 60 && !settled; n++) {
    await flush();
    e.step(ts);
    ts += 25;
    await flush();
  }
  return promise;
}

const noMask = (el) => !el.style.maskImage;
const levelOf = (v) => motion.MASKS.indexOf(v);

test('SWAP is exported with fast/ease both ways and no shift; RECIPES has no swap', () => {
  assert.ok(motion.SWAP, 'SWAP exported');
  assert.deepEqual([...motion.SWAP.in], ['--sl-motion-fast', '--sl-motion-ease']);
  assert.deepEqual([...motion.SWAP.out], ['--sl-motion-fast', '--sl-motion-ease']);
  assert.ok(!('shift' in motion.SWAP) || !motion.SWAP.shift, 'no shift');
  assert.deepEqual(Object.keys(motion.RECIPES), ['dialog', 'toast', 'tooltip', 'segmented', 'disclosure', 'skeleton']);
});

test('swapContent calls update(el) once after the out phase, dissolves in, resolves true', async () => {
  assert.equal(typeof motion.swapContent, 'function');
  const e = env();
  const el = makeEl(e);
  const calls = [];
  const p = motion.swapContent(el, (n) => calls.push([n, el.masks.length]));
  e.step(0);
  await flush();
  e.step(25);
  await flush();
  assert.equal(calls.length, 0, 'not yet: out phase still running');
  assert.ok(el.masks.length > 0, 'a mask was applied');
  assert.equal(await drive(e, p, 50), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], el, 'same node');
  assert.ok(el.masks.length > calls[0][1], 'the in phase wrote masks after update');
  assert.ok(noMask(el), 'no mask left');
  assert.ok(!el.style.translate || el.style.translate === 'none');
});

test('swapContent never writes a translate other than none', async () => {
  const e = env();
  const el = makeEl(e);
  await drive(e, motion.swapContent(el, () => {}));
  for (const t of el.translates) assert.ok(t === 'none' || t === '' || t == null, `translate ${t}`);
});

test('reduced motion: update runs before the promise resolves, true', async () => {
  const e = env({ reduced: true });
  const el = makeEl(e);
  let ran = false;
  const p = motion.swapContent(el, () => { ran = true; });
  assert.equal(await p, true);
  assert.ok(ran);
  assert.equal(e.pending(), 0);
  assert.ok(noMask(el));
});

test('zero --sl-motion-fast: update runs at once, true', async () => {
  const e = env({ fast: '0ms' });
  const el = makeEl(e);
  let ran = 0;
  assert.equal(await motion.swapContent(el, () => { ran++; }), true);
  assert.equal(ran, 1);
  assert.ok(noMask(el));
});

test('update throwing rejects with that error and dissolves back in', async () => {
  const e = env();
  const el = makeEl(e);
  const boom = new Error('boom');
  let at = -1;
  const p = motion.swapContent(el, () => { at = el.masks.length; throw boom; });
  p.catch(() => {});
  await assert.rejects(drive(e, p), (err) => err === boom);
  assert.ok(at >= 0);
  assert.ok(el.masks.length > at, 'dissolved back in after the throw');
  assert.ok(noMask(el), 'no mask left');
});

test('a second swap cancels the first (false) and continues from the current level', async () => {
  const e = env();
  const el = makeEl(e);
  let first = 0;
  let second = 0;
  const a = motion.swapContent(el, () => { first++; });
  e.step(0);
  await flush();
  e.step(25);
  await flush();
  const before = levelOf(el.masks[el.masks.length - 1]);
  assert.ok(before > 0 && before < 64, `mid-level ${before}`);
  const n = el.masks.length;
  const b = motion.swapContent(el, () => { second++; });
  assert.equal(await a, false);
  const written = el.masks.slice(n).map(levelOf).filter((k) => k >= 0);
  assert.ok(written.length > 0);
  assert.ok(Math.abs(written[0] - before) <= 2, `starts at ${written[0]}, was ${before}`);
  assert.equal(await drive(e, b, 100), true);
  assert.equal(first, 0);
  assert.equal(second, 1);
  assert.ok(noMask(el));
});

test('a dissolveIn or dissolveOut during a swap makes the swap resolve false', async () => {
  for (const fn of ['dissolveIn', 'dissolveOut']) {
    const e = env();
    const el = makeEl(e);
    let ran = 0;
    const a = motion.swapContent(el, () => { ran++; });
    e.step(0);
    await flush();
    const d = motion[fn](el, 'dialog');
    assert.equal(await a, false, fn);
    assert.equal(ran, 0);
    await drive(e, d);
    assert.ok(noMask(el));
  }
});
