import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as motion from '../packages/ui-kit/motion.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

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
  const log = { mask: [], translate: [] };
  const store = {};
  const style = {};
  for (const p of ['maskImage', 'translate']) {
    Object.defineProperty(style, p, {
      get: () => store[p],
      set: (v) => {
        store[p] = v;
        (p === 'translate' ? log.translate : log.mask).push(v);
      },
      enumerable: true,
    });
  }
  return { ownerDocument: e.doc, isConnected: true, style, log };
}

const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

async function drive(e, promise, max = 60, ts0 = 0) {
  let settled = false;
  promise.then(() => { settled = true; }, () => { settled = true; });
  let ts = ts0;
  for (let n = 0; n < max && !settled; n++) {
    await flush();
    e.step(ts);
    ts += 50;
    await flush();
  }
  return promise;
}

const noTranslate = (el) =>
  assert.ok(el.log.translate.every((v) => v === 'none' || v === '' || v === undefined), `translate writes: ${el.log.translate}`);

test('swap recipe: fast/ease both ways, no shift; six existing recipes keep theirs', () => {
  const r = motion.RECIPES.swap;
  assert.ok(r);
  assert.deepEqual([...r.in], ['--sl-motion-fast', '--sl-motion-ease']);
  assert.deepEqual([...r.out], ['--sl-motion-fast', '--sl-motion-ease']);
  assert.ok(!('shift' in r) || r.shift == null);
  for (const k of ['dialog', 'toast', 'tooltip', 'segmented', 'disclosure', 'skeleton']) {
    assert.ok(motion.RECIPES[k].shift, `${k} keeps its shift`);
  }
});

test('swapContent updates once after the out phase, dissolves in, resolves true, leaves nothing', async () => {
  assert.equal(typeof motion.swapContent, 'function');
  const e = env();
  const el = makeEl(e);
  const calls = [];
  const p = motion.swapContent(el, (node) => calls.push([node, el.log.mask.length]));
  await flush();
  e.step(0);
  await flush();
  assert.equal(calls.length, 0, 'not before the out phase ends');
  e.step(25);
  await flush();
  assert.equal(calls.length, 0);
  e.step(50);
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], el, 'same node');
  assert.equal(await drive(e, p, 60, 100), true);
  assert.equal(calls.length, 1);
  assert.ok(el.log.mask.length > calls[0][1], 'the in phase masked after update');
  assert.ok(!el.style.maskImage);
  noTranslate(el);
  assert.ok(!el.style.translate || el.style.translate === 'none');
});

test('under reduced motion update runs before the promise resolves, true, no frames', async () => {
  const e = env({ reduced: true });
  const el = makeEl(e);
  let n = 0;
  assert.equal(await motion.swapContent(el, () => { n++; }), true);
  assert.equal(n, 1);
  assert.equal(e.pending(), 0);
  assert.ok(!el.style.maskImage);
});

test('with a zero fast token update runs and it resolves true', async () => {
  const e = env({ fast: '0ms' });
  const el = makeEl(e);
  let n = 0;
  assert.equal(await motion.swapContent(el, () => { n++; }), true);
  assert.equal(n, 1);
  assert.ok(!el.style.maskImage);
});

test('when update throws the promise rejects with it and the element ends unmasked', async () => {
  const e = env();
  const el = makeEl(e);
  const boom = new Error('boom');
  const p = motion.swapContent(el, () => { throw boom; });
  const outcome = p.then(() => 'resolved', (err) => err);
  assert.equal(await drive(e, outcome, 60), boom);
  assert.ok(!el.style.maskImage);
  noTranslate(el);
  assert.equal(e.pending(), 0);
});

test('a second swap makes the first resolve false and starts from the current mask level', async () => {
  const e = env();
  const el = makeEl(e);
  let first = 0;
  let second = 0;
  const p1 = motion.swapContent(el, () => { first++; });
  await flush();
  e.step(0);
  await flush();
  e.step(25);
  await flush();
  const before = el.log.mask.filter(Boolean).at(-1);
  assert.ok(before && before !== motion.MASKS[64] && before !== motion.MASKS[0], 'mid-dissolve level');
  const mark = el.log.mask.length;
  const p2 = motion.swapContent(el, () => { second++; });
  assert.equal(await p1, false);
  assert.equal(first, 0, 'the cancelled swap never updates');
  const firstWrite = el.log.mask.slice(mark).find(Boolean);
  assert.equal(firstWrite, before, 'carries the level over');
  assert.equal(await drive(e, p2, 60, 100), true);
  assert.equal(second, 1);
  assert.ok(!el.style.maskImage);
});

for (const fn of ['dissolveIn', 'dissolveOut']) {
  test(`${fn} during a swap makes the swap resolve false`, async () => {
    const e = env();
    const el = makeEl(e);
    let n = 0;
    const p = motion.swapContent(el, () => { n++; });
    await flush();
    e.step(0);
    await flush();
    const d = motion[fn](el, 'tooltip');
    assert.equal(await p, false);
    assert.equal(n, 0);
    await drive(e, d, 60, 100);
  });
}

test('showcase demos call swapContent; no copy-prompt button added', () => {
  const html = read('packages/ui-kit/showcase/index.html');
  assert.ok((html.match(/swapContent/g) || []).length >= 2);
  assert.ok(!/copy-prompt/i.test(html));
});

test('docs mention swapContent', () => {
  for (const p of [
    'packages/ui-kit/agent/catalog.md',
    'docs/design-language.md',
    'packages/ui-kit/agent/design-language.md',
  ]) assert.match(read(p), /swapContent/, p);
});
