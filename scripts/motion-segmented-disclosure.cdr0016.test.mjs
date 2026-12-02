import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as motion from '../packages/ui-kit/motion.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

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
  const byId = new Map();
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
  const doc = { defaultView: view, getElementById: (i) => byId.get(i) ?? null };
  const step = (ts) => {
    const q = queue;
    queue = [];
    for (const [, cb] of q) cb(ts);
  };
  return { view, doc, step, byId, pending: () => queue.length };
}

function node(e, attrs = {}, extra = {}) {
  const a = new Map(Object.entries(attrs));
  const writes = [];
  const style = new Proxy({}, {
    set(t, k, v) {
      t[k] = v;
      writes.push([k, v]);
      return true;
    },
  });
  const el = {
    ownerDocument: e.doc,
    isConnected: true,
    style,
    writes,
    hidden: false,
    getAttribute: (k) => (a.has(k) ? a.get(k) : null),
    setAttribute: (k, v) => { a.set(k, String(v)); },
    hasAttribute: (k) => a.has(k),
    removeAttribute: (k) => { a.delete(k); },
    getRootNode: () => e.doc,
    attrs: a,
    ...extra,
  };
  return el;
}

function segments(e, n, selected, attr = 'aria-selected') {
  const parent = { children: [] };
  const items = [];
  for (let i = 0; i < n; i++) {
    const it = node(e, { [attr]: i === selected ? 'true' : 'false' });
    it.parentElement = parent;
    it.parentNode = parent;
    it.compareDocumentPosition = (o) => {
      const a = items.indexOf(it);
      const b = items.indexOf(o);
      return b > a ? 4 : b < a ? 2 : 0;
    };
    items.push(it);
  }
  parent.children = items;
  parent.childNodes = items;
  parent.querySelectorAll = () => items;
  parent.querySelector = () => items[0];
  parent.ownerDocument = e.doc;
  return items;
}

async function drive(e, promise, tick) {
  let settled = false;
  promise.then(() => { settled = true; }, () => { settled = true; });
  let ts = 0;
  for (let n = 0; n < 60 && !settled; n++) {
    await Promise.resolve();
    e.step(ts);
    tick?.();
    ts += 50;
    await Promise.resolve();
  }
  return promise;
}

const dirty = (el) => ['maskImage', 'webkitMaskImage', 'translate', 'transition'].filter((p) => el.style[p]);
const firstTranslate = (el) => el.writes.find(([k]) => k === 'translate')?.[1];

test('the four helpers are exported', () => {
  for (const k of ['selectSegment', 'openDisclosure', 'closeDisclosure', 'toggleDisclosure']) {
    assert.equal(typeof motion[k], 'function', k);
  }
});

for (const attr of ['aria-selected', 'aria-pressed']) {
  test(`selectSegment on the selected item (${attr}) resolves true and changes nothing`, async () => {
    const e = env();
    const items = segments(e, 3, 1, attr);
    const before = items.map((i) => [...i.attrs]);
    assert.equal(await motion.selectSegment(items[1]), true);
    assert.deepEqual(items.map((i) => [...i.attrs]), before);
    for (const i of items) assert.equal(i.writes.length, 0);
    assert.equal(e.pending(), 0);
  });

  test(`selectSegment forward (${attr}): selects at once, old unselected after the out phase`, async () => {
    const e = env();
    const items = segments(e, 3, 0, attr);
    const p = motion.selectSegment(items[2]);
    assert.equal(items[2].getAttribute(attr), 'true', 'new selected at once');
    assert.equal(items[0].getAttribute(attr), 'true', 'old still selected while it dissolves');
    assert.equal(await drive(e, p), true);
    assert.equal(items[0].getAttribute(attr), 'false');
    assert.equal(items[2].getAttribute(attr), 'true');
    assert.deepEqual(dirty(items[0]), []);
    assert.deepEqual(dirty(items[2]), []);
  });
}

test('selectSegment direction +1 when the new item follows: old leaves +x, new arrives from -x', async () => {
  const e = env();
  const items = segments(e, 3, 0);
  const p = motion.selectSegment(items[2]);
  assert.match(firstTranslate(items[2]) ?? '', /^-4px 0/);
  await drive(e, p, () => {});
  const outMove = items[0].writes.filter(([k]) => k === 'translate').map(([, v]) => v);
  assert.ok(outMove.some((v) => /^[1-9][\d.]*px 0/.test(v)), `old moves toward +x: ${outMove}`);
  assert.ok(!outMove.some((v) => /^-\d/.test(v)), 'old never moves toward -x');
});

test('selectSegment direction -1 when the new item precedes: mirrored', async () => {
  const e = env();
  const items = segments(e, 3, 2);
  const p = motion.selectSegment(items[0]);
  assert.match(firstTranslate(items[0]) ?? '', /^[1-9][\d.]*px 0/);
  await drive(e, p);
  const outMove = items[2].writes.filter(([k]) => k === 'translate').map(([, v]) => v);
  assert.ok(outMove.some((v) => /^-[1-9][\d.]*px 0/.test(v)), `old moves toward -x: ${outMove}`);
  assert.equal(items[2].getAttribute('aria-selected'), 'false');
});

test('selectSegment resolves false when a phase is cancelled', async () => {
  for (const which of [0, 1]) {
    const e = env();
    const items = segments(e, 2, 0);
    const p = motion.selectSegment(items[1]);
    e.step(0);
    if (which === 0) motion.dissolveOut(items[0], 'segmented');
    else motion.dissolveIn(items[1], 'segmented');
    assert.equal(await p, false);
  }
});

function disclosure(e, { expanded = 'false', hidden = true } = {}) {
  const panel = node(e, {}, { hidden });
  e.byId.set('p1', panel);
  const button = node(e, { 'aria-expanded': expanded, 'aria-controls': 'p1' });
  return { button, panel };
}

test('openDisclosure expands, unhides at once, dissolves in, resolves true', async () => {
  const e = env();
  const { button, panel } = disclosure(e);
  const p = motion.openDisclosure(button);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
  // disclosure drops in from above: it starts at the hidden end, -y
  assert.match(firstTranslate(panel) ?? '', /^0 -4px/);
  assert.equal(await drive(e, p), true);
  assert.equal(panel.hidden, false);
  assert.deepEqual(dirty(panel), []);
});

test('closeDisclosure sets expanded false at once, hides only after the out phase', async () => {
  const e = env();
  const { button, panel } = disclosure(e, { expanded: 'true', hidden: false });
  const p = motion.closeDisclosure(button);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.hidden, false, 'still shown while dissolving');
  assert.ok(panel.writes.some(([k]) => k === 'maskImage'));
  assert.equal(await drive(e, p), true);
  assert.equal(panel.hidden, true);
  assert.deepEqual(dirty(panel), []);
});

test('a cancelled close resolves false and leaves the panel shown', async () => {
  const e = env();
  const { button, panel } = disclosure(e, { expanded: 'true', hidden: false });
  const c = motion.closeDisclosure(button);
  e.step(0);
  const o = motion.openDisclosure(button);
  assert.equal(await c, false);
  assert.equal(await drive(e, o), true);
  assert.equal(panel.hidden, false);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
});

test('a cancelled open resolves false', async () => {
  const e = env();
  const { button, panel } = disclosure(e);
  const o = motion.openDisclosure(button);
  e.step(0);
  motion.dissolveOut(panel, 'disclosure');
  assert.equal(await o, false);
});

test('toggleDisclosure opens when not "true" and closes when "true"', async () => {
  const e = env();
  const { button, panel } = disclosure(e);
  assert.equal(await drive(e, motion.toggleDisclosure(button)), true);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
  assert.equal(await drive(e, motion.toggleDisclosure(button)), true);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.hidden, true);
  button.removeAttribute('aria-expanded');
  assert.equal(await drive(e, motion.toggleDisclosure(button)), true);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
});

for (const [label, opts] of [['reduced motion', { reduced: true }], ['zero duration', { mid: '0ms', fast: '0ms' }]]) {
  test(`all four helpers are immediate under ${label}`, async () => {
    const e = env(opts);
    const items = segments(e, 2, 0);
    assert.equal(await motion.selectSegment(items[1]), true);
    assert.equal(items[0].getAttribute('aria-selected'), 'false');
    assert.equal(items[1].getAttribute('aria-selected'), 'true');
    const { button, panel } = disclosure(e);
    assert.equal(await motion.openDisclosure(button), true);
    assert.equal(panel.hidden, false);
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    assert.equal(await motion.closeDisclosure(button), true);
    assert.equal(panel.hidden, true);
    assert.equal(await motion.toggleDisclosure(button), true);
    assert.equal(panel.hidden, false);
    assert.equal(e.pending(), 0);
    assert.deepEqual(dirty(panel), []);
  });
}

test('a missing element or aria-controls target rejects with a motion.js: TypeError', async () => {
  const e = env();
  const orphan = node(e, { 'aria-expanded': 'false', 'aria-controls': 'nope' });
  const bare = node(e, { 'aria-expanded': 'false' });
  const calls = [
    () => motion.selectSegment(undefined),
    () => motion.openDisclosure(undefined),
    () => motion.closeDisclosure(null),
    () => motion.toggleDisclosure(undefined),
    () => motion.openDisclosure(orphan),
    () => motion.closeDisclosure(orphan),
    () => motion.toggleDisclosure(orphan),
    () => motion.openDisclosure(bare),
  ];
  for (const c of calls) {
    await assert.rejects(async () => c(), (err) => err instanceof TypeError && err.message.startsWith('motion.js:'));
  }
});

test('showcase no longer defines select() or setOpen() and calls the helpers', () => {
  const html = read('showcase/index.html');
  assert.doesNotMatch(html, /function\s+select\s*\(/);
  assert.doesNotMatch(html, /function\s+setOpen\s*\(/);
  assert.doesNotMatch(html, /(?:const|let|var)\s+(?:select|setOpen)\s*=/);
  assert.match(html, /selectSegment/);
  assert.match(html, /toggleDisclosure|openDisclosure|closeDisclosure/);
});

test('catalog.md lists the four helpers; no root DESIGN.md', () => {
  const cat = read('packages/ui-kit/agent/catalog.md');
  for (const k of ['selectSegment', 'openDisclosure', 'closeDisclosure', 'toggleDisclosure']) {
    assert.ok(cat.includes(k), k);
  }
  assert.equal(existsSync(new URL('../DESIGN.md', import.meta.url)), false);
});
