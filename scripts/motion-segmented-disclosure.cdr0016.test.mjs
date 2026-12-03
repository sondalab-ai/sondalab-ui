import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as motion from '../packages/ui-kit/motion.js';

globalThis.Node ??= {
  DOCUMENT_POSITION_DISCONNECTED: 1,
  DOCUMENT_POSITION_PRECEDING: 2,
  DOCUMENT_POSITION_FOLLOWING: 4,
  DOCUMENT_POSITION_CONTAINS: 8,
  DOCUMENT_POSITION_CONTAINED_BY: 16,
};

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
  const byId = new Map();
  const doc = { defaultView: view, getElementById: (i) => byId.get(i) ?? null, byId };
  const step = (ts) => {
    const q = queue;
    queue = [];
    for (const [, cb] of q) cb(ts);
  };
  return { view, doc, step, pending: () => queue.length };
}

function makeEl(e, extra = {}) {
  const attrs = new Map();
  const el = {
    ownerDocument: e.doc,
    isConnected: true,
    style: {},
    hidden: false,
    maskSeen: false,
    getAttribute: (n) => (attrs.has(n) ? attrs.get(n) : null),
    setAttribute: (n, v) => attrs.set(n, String(v)),
    hasAttribute: (n) => attrs.has(n),
    removeAttribute: (n) => attrs.delete(n),
    ...extra,
  };
  return el;
}

const dirty = (el) =>
  ['maskImage', 'webkitMaskImage', 'translate', 'transition'].filter((p) => el.style[p]);

async function drive(e, promise, els = []) {
  let settled = false;
  promise.then(() => { settled = true; }, () => { settled = true; });
  let ts = 0;
  for (let n = 0; n < 40 && !settled; n++) {
    await Promise.resolve();
    e.step(ts);
    for (const el of els) if (el.style.maskImage) el.maskSeen = true;
    ts += 50;
    await Promise.resolve();
  }
  return promise;
}

/** A group of items sharing a parent; `attr` is the selection attribute. */
function group(e, n, selected, attr = 'aria-selected') {
  const items = [];
  const parent = makeEl(e, {
    children: items,
    querySelectorAll(sel) {
      const m = [...sel.matchAll(/\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]/g)];
      return items.filter((it) =>
        m.every(([, a, v]) => (v === undefined ? it.hasAttribute(a) : it.getAttribute(a) === v)),
      );
    },
  });
  for (let i = 0; i < n; i++) {
    const it = makeEl(e, {
      parentElement: parent,
      parentNode: parent,
      closest: () => parent,
      compareDocumentPosition(other) {
        const a = items.indexOf(this);
        const b = items.indexOf(other);
        return b > a ? 4 : b < a ? 2 : 0;
      },
      get previousElementSibling() { return items[items.indexOf(this) - 1] ?? null; },
      get nextElementSibling() { return items[items.indexOf(this) + 1] ?? null; },
    });
    it.setAttribute(attr, i === selected ? 'true' : 'false');
    items.push(it);
  }
  return { items, parent };
}

for (const attr of ['aria-selected', 'aria-pressed']) {
  test(`selectSegment on the selected item (${attr}) resolves true and changes nothing`, async () => {
    assert.equal(typeof motion.selectSegment, 'function');
    const e = env();
    const { items } = group(e, 3, 1, attr);
    const before = items.map((it) => [it.getAttribute(attr), JSON.stringify(it.style)]);
    assert.equal(await motion.selectSegment(items[1]), true);
    assert.deepEqual(items.map((it) => [it.getAttribute(attr), JSON.stringify(it.style)]), before);
    assert.equal(e.pending(), 0);
  });

  test(`selectSegment (${attr}) selects the new item at once and unselects the old when out ends`, async () => {
    const e = env();
    const { items } = group(e, 3, 0, attr);
    const p = motion.selectSegment(items[2]);
    assert.equal(items[2].getAttribute(attr), 'true', 'new item selected in the same task');
    assert.equal(items[0].getAttribute(attr), 'true', 'old item still selected while it dissolves out');
    assert.ok(items[2].style.maskImage, 'dissolveIn ran on the new item');
    assert.ok(items[0].style.maskImage, 'dissolveOut ran on the old item');
    assert.equal(await drive(e, p, items), true);
    assert.equal(items[0].getAttribute(attr), 'false');
    assert.equal(items[2].getAttribute(attr), 'true');
    assert.equal(items[1].getAttribute(attr), 'false');
    assert.deepEqual(dirty(items[0]), []);
    assert.deepEqual(dirty(items[2]), []);
  });
}

test('selectSegment moves toward the new item: direction +1 when it follows, -1 when it precedes', async () => {
  const e1 = env();
  const fwd = group(e1, 3, 0);
  const p1 = motion.selectSegment(fwd.items[2]);
  assert.equal(fwd.items[2].style.translate, '-4px 0', 'arrives from the old side');
  await drive(e1, p1, fwd.items);

  const e2 = env();
  const back = group(e2, 3, 2);
  const p2 = motion.selectSegment(back.items[0]);
  assert.equal(back.items[0].style.translate, '4px 0');
  await drive(e2, p2, back.items);
});

test('selectSegment out phase leaves the old item toward the new one', async () => {
  const e = env();
  const { items } = group(e, 3, 0);
  const p = motion.selectSegment(items[2]);
  e.step(0);
  e.step(50);
  const out = items[0].style.translate;
  assert.match(out, /^[\d.]+px 0$/, `old item moves right (+x) toward a later item, got ${out}`);
  assert.notEqual(parseFloat(out), 0);
  await drive(e, p, items);
});

test('selectSegment resolves false when either phase is cancelled', async () => {
  for (const which of [0, 2]) {
    const e = env();
    const { items } = group(e, 3, 0);
    const p = motion.selectSegment(items[2]);
    e.step(0);
    motion.dissolveIn(items[which], 'segmented');
    assert.equal(await drive(e, p, items), false, `cancelled item ${which}`);
  }
});

test('selectSegment is immediate under reduced motion and with a zero duration', async () => {
  for (const opts of [{ reduced: true }, { mid: '0ms', fast: '0ms' }]) {
    const e = env(opts);
    const { items } = group(e, 3, 0);
    const p = motion.selectSegment(items[2]);
    assert.equal(items[2].getAttribute('aria-selected'), 'true');
    assert.equal(await p, true);
    assert.equal(items[0].getAttribute('aria-selected'), 'false');
    assert.equal(e.pending(), 0);
    assert.deepEqual(dirty(items[0]), []);
    assert.deepEqual(dirty(items[2]), []);
  }
});

function disclosure(e, expanded = false) {
  const panel = makeEl(e, { hidden: !expanded });
  const button = makeEl(e);
  button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  button.setAttribute('aria-controls', 'panel-1');
  e.doc.byId.set('panel-1', panel);
  return { button, panel };
}

test('openDisclosure expands, unhides the panel at once, dissolves in and resolves true', async () => {
  assert.equal(typeof motion.openDisclosure, 'function');
  const e = env();
  const { button, panel } = disclosure(e);
  const p = motion.openDisclosure(button);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
  assert.ok(panel.style.maskImage, 'masked while it runs');
  assert.equal(panel.style.translate, '0 -4px', 'disclosure recipe drops in from above');
  assert.equal(await drive(e, p, [panel]), true);
  assert.equal(panel.hidden, false);
  assert.deepEqual(dirty(panel), []);
});

test('closeDisclosure collapses at once, hides the panel after the out phase', async () => {
  assert.equal(typeof motion.closeDisclosure, 'function');
  const e = env();
  const { button, panel } = disclosure(e, true);
  const p = motion.closeDisclosure(button);
  await Promise.resolve();
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.hidden, false, 'still shown while dissolving');
  assert.ok(panel.style.maskImage);
  assert.equal(await drive(e, p, [panel]), true);
  assert.equal(panel.hidden, true);
  assert.deepEqual(dirty(panel), []);
});

test('closeDisclosure cancelled by openDisclosure resolves false and leaves the panel shown', async () => {
  const e = env();
  const { button, panel } = disclosure(e, true);
  const c = motion.closeDisclosure(button);
  e.step(0);
  const o = motion.openDisclosure(button);
  assert.equal(await c, false);
  assert.equal(await drive(e, o, [panel]), true);
  assert.equal(panel.hidden, false);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
});

test('openDisclosure resolves false when cancelled', async () => {
  const e = env();
  const { button, panel } = disclosure(e);
  const p = motion.openDisclosure(button);
  e.step(0);
  motion.dissolveOut(panel, 'disclosure');
  assert.equal(await drive(e, p, [panel]), false);
});

test('toggleDisclosure opens unless aria-expanded is "true", then closes', async () => {
  assert.equal(typeof motion.toggleDisclosure, 'function');
  const e = env();
  const { button, panel } = disclosure(e);
  assert.equal(await drive(e, motion.toggleDisclosure(button), [panel]), true);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
  assert.equal(await drive(e, motion.toggleDisclosure(button), [panel]), true);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.hidden, true);

  const e2 = env();
  const d2 = disclosure(e2);
  d2.button.removeAttribute('aria-expanded');
  const p = motion.toggleDisclosure(d2.button);
  assert.equal(d2.button.getAttribute('aria-expanded'), 'true', 'a missing attribute opens');
  await drive(e2, p, [d2.panel]);
});

test('disclosure helpers are immediate under reduced motion and with a zero duration', async () => {
  for (const opts of [{ reduced: true }, { mid: '0ms', fast: '0ms' }]) {
    const e = env(opts);
    const { button, panel } = disclosure(e);
    assert.equal(await motion.openDisclosure(button), true);
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    assert.equal(panel.hidden, false);
    assert.equal(await motion.closeDisclosure(button), true);
    assert.equal(button.getAttribute('aria-expanded'), 'false');
    assert.equal(panel.hidden, true);
    assert.equal(e.pending(), 0);
    assert.deepEqual(dirty(panel), []);
  }
});

test('a missing element or aria-controls target rejects with a motion.js TypeError', async () => {
  for (const name of ['selectSegment', 'openDisclosure', 'closeDisclosure', 'toggleDisclosure']) {
    const fn = motion[name];
    assert.equal(typeof fn, 'function', name);
    await assert.rejects(async () => fn(null), (err) => err instanceof TypeError && err.message.startsWith('motion.js:'), `${name}(null)`);
  }
  for (const name of ['openDisclosure', 'closeDisclosure', 'toggleDisclosure']) {
    const e = env();
    const button = makeEl(e);
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'nope');
    await assert.rejects(async () => motion[name](button), (err) => err instanceof TypeError && err.message.startsWith('motion.js:'), `${name} with no target`);
    const bare = makeEl(e);
    await assert.rejects(async () => motion[name](bare), (err) => err instanceof TypeError && err.message.startsWith('motion.js:'), `${name} with no aria-controls`);
  }
});

test('the showcase calls the helpers instead of its own select() and setOpen()', () => {
  const html = readFileSync(new URL('../showcase/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /function\s+select\s*\(/);
  assert.doesNotMatch(html, /function\s+setOpen\s*\(/);
  assert.doesNotMatch(html, /\b(?:const|let|var)\s+(?:select|setOpen)\s*=/);
  assert.match(html, /selectSegment\s*\(/);
  assert.match(html, /(?:toggleDisclosure|openDisclosure|closeDisclosure)\s*\(/);
});

test('the catalog lists the four helpers', () => {
  const md = readFileSync(new URL('../packages/ui-kit/agent/catalog.md', import.meta.url), 'utf8');
  for (const n of ['selectSegment', 'openDisclosure', 'closeDisclosure', 'toggleDisclosure']) {
    assert.ok(md.includes(n), n);
  }
});
