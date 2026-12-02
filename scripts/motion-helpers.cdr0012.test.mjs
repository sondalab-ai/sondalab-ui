import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as motion from '../packages/ui-kit/motion.js';
import { readFileSync } from 'node:fs';

const KINDS = [
  ['Dialog', 'dialog'],
  ['Toast', 'toast'],
  ['Tooltip', 'tooltip'],
];

function env({ reduced = false, mid = '100ms', fast = '50ms' } = {}) {
  const tokens = {
    '--sl-motion-mid': mid,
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

function makeEl(e, kind) {
  const el = {
    ownerDocument: e.doc,
    isConnected: true,
    style: {},
    hidden: kind !== 'dialog',
    open: false,
    maskSeen: false,
  };
  if (kind === 'dialog') {
    el.showModal = () => { el.open = true; };
    el.close = () => { el.open = false; };
  }
  return el;
}

const visible = (el, kind) => (kind === 'dialog' ? el.open : !el.hidden);
const dirty = (el) =>
  ['maskImage', 'webkitMaskImage', 'translate', 'transition'].filter((p) => el.style[p]);

async function drive(e, promise, el) {
  let settled = false;
  promise.then(() => { settled = true; });
  let ts = 0;
  for (let n = 0; n < 40 && !settled; n++) {
    await Promise.resolve();
    e.step(ts);
    if (el && el.style.maskImage) el.maskSeen = true;
    ts += 50;
    await Promise.resolve();
  }
  return promise;
}

for (const [Name, kind] of KINDS) {
  const open = motion[`open${Name}`];
  const close = motion[`close${Name}`];

  test(`open${Name} shows the element at once, resolves true, leaves nothing inline`, async () => {
    assert.equal(typeof open, 'function');
    const e = env();
    const el = makeEl(e, kind);
    const p = open(el);
    assert.ok(visible(el, kind), 'visible in the same task');
    assert.equal(await drive(e, p, el), true);
    assert.ok(el.maskSeen, 'a mask was applied while it ran');
    assert.ok(visible(el, kind));
    assert.deepEqual(dirty(el), []);
  });

  test(`close${Name} hides after the dissolve and resolves true`, async () => {
    assert.equal(typeof close, 'function');
    const e = env();
    const el = makeEl(e, kind);
    if (kind === 'dialog') el.open = true; else el.hidden = false;
    const p = close(el);
    assert.ok(visible(el, kind), 'still visible while dissolving');
    assert.equal(await drive(e, p, el), true);
    assert.ok(!visible(el, kind), 'hidden once resolved');
    assert.deepEqual(dirty(el), []);
  });

  test(`close${Name} then open${Name} cancels the close and ends open`, async () => {
    const e = env();
    const el = makeEl(e, kind);
    if (kind === 'dialog') el.open = true; else el.hidden = false;
    const c = close(el);
    e.step(0);
    const o = open(el);
    assert.equal(await c, false);
    assert.equal(await drive(e, o, el), true);
    assert.ok(visible(el, kind));
    assert.deepEqual(dirty(el), []);
  });

  test(`${Name} helpers are immediate under reduced motion`, async () => {
    const e = env({ reduced: true });
    const el = makeEl(e, kind);
    const o = open(el);
    assert.ok(visible(el, kind));
    assert.equal(await o, true);
    const c = close(el);
    assert.equal(await c, true);
    assert.ok(!visible(el, kind));
    assert.equal(e.pending(), 0);
    assert.deepEqual(dirty(el), []);
  });

  test(`${Name} helpers are immediate with a zero duration token`, async () => {
    const e = env({ mid: '0ms', fast: '0ms' });
    const el = makeEl(e, kind);
    assert.equal(await open(el), true);
    assert.ok(visible(el, kind));
    assert.equal(await close(el), true);
    assert.ok(!visible(el, kind));
    assert.deepEqual(dirty(el), []);
  });
}

test('existing exports are unchanged', () => {
  for (const k of ['dissolveIn', 'dissolveOut', 'RECIPES', 'MASKS']) assert.ok(k in motion, k);
  assert.equal(motion.MASKS.length, 65);
  assert.deepEqual(Object.keys(motion.RECIPES), ['dialog', 'toast', 'tooltip', 'segmented', 'disclosure', 'skeleton']);
});

test('motion.d.ts declares every helper', () => {
  const d = readFileSync(new URL('../packages/ui-kit/motion.d.ts', import.meta.url), 'utf8');
  for (const [Name] of KINDS) {
    for (const v of ['open', 'close']) {
      assert.match(d, new RegExp(`function ${v}${Name}\\b`));
    }
  }
});
