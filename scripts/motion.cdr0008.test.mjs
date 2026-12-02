// CDR-0008: kit motion (motion.js, tokens, packaging, docs, showcase).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const kit = join(root, 'packages/ui-kit');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('components.css defines the three motion tokens on the root', () => {
  const css = read('packages/ui-kit/components.css');
  assert.match(css, /--sl-motion-shift-sm:\s*4px/);
  assert.match(css, /--sl-motion-shift-md:\s*6px/);
  assert.match(css, /--sl-motion-stagger:\s*60ms/);
});

test('the three tokens resolve to 0 under prefers-reduced-motion', () => {
  const css = read('packages/ui-kit/components.css');
  const blocks = [...css.matchAll(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/g)];
  let found = { sm: false, md: false, st: false };
  for (const m of blocks) {
    let depth = 1, i = m.index + m[0].length;
    const start = i;
    while (i < css.length && depth > 0) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
      i++;
    }
    const body = css.slice(start, i);
    if (/--sl-motion-shift-sm:\s*0(px|ms)?\s*[;}]/.test(body)) found.sm = true;
    if (/--sl-motion-shift-md:\s*0(px|ms)?\s*[;}]/.test(body)) found.md = true;
    if (/--sl-motion-stagger:\s*0(px|ms|s)?\s*[;}]/.test(body)) found.st = true;
  }
  assert.deepEqual(found, { sm: true, md: true, st: true });
});

test('motion tokens are not in the palette tokens file', () => {
  assert.doesNotMatch(read('sondalab.tokens.json'), /motion-shift|motion-stagger|shift-sm|shift-md/);
});

test('package.json exports and ships motion.js and motion.d.ts', () => {
  const pkg = JSON.parse(read('packages/ui-kit/package.json'));
  assert.equal(pkg.exports['./motion.js'], './motion.js');
  assert.ok(pkg.files.includes('motion.js'));
  assert.ok(pkg.files.includes('motion.d.ts'));
});

test('motion.d.ts types dissolveIn and dissolveOut', () => {
  assert.ok(existsSync(join(kit, 'motion.d.ts')));
  const d = read('packages/ui-kit/motion.d.ts');
  assert.match(d, /export\s+(declare\s+)?function\s+dissolveIn\b/);
  assert.match(d, /export\s+(declare\s+)?function\s+dissolveOut\b/);
});

test('motion.js exports dissolveIn and dissolveOut and builds on dither-core', async () => {
  const mod = await import(pathToFileURL(join(kit, 'motion.js')).href);
  assert.equal(typeof mod.dissolveIn, 'function');
  assert.equal(typeof mod.dissolveOut, 'function');
  const src = read('packages/ui-kit/motion.js');
  assert.match(src, /dither-core\.js/);
  assert.match(src, /getComputedStyle/);
  assert.match(src, /crispEdges/);
  assert.doesNotMatch(src, /blur\s*\(/);
});

function fakeEnv({ reduced, tokens = {} }) {
  const props = {
    '--sl-motion-fast': '120ms', '--sl-motion-mid': '240ms', '--sl-motion-slow': '420ms',
    '--sl-motion-shift-sm': '4px', '--sl-motion-shift-md': '6px', '--sl-motion-stagger': '60ms',
    '--sl-motion-enter': 'cubic-bezier(0.2, 0, 0, 1)', '--sl-motion-ease': 'cubic-bezier(0.4, 0, 0.2, 1)',
    ...tokens,
  };
  let t = 0;
  const rafs = [];
  globalThis.getComputedStyle = () => ({ getPropertyValue: (k) => props[k] ?? '' });
  globalThis.matchMedia = (q) => ({ matches: reduced && /reduced-motion/.test(q), media: q, addEventListener() {}, removeEventListener() {} });
  globalThis.requestAnimationFrame = (f) => { rafs.push(f); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  const perf = { now: () => t };
  try { Object.defineProperty(globalThis, 'performance', { value: perf, configurable: true }); } catch {}
  const sets = [];
  const style = new Proxy({}, {
    set(o, k, v) { sets.push([k, v]); o[k] = v; return true; },
  });
  style.setProperty = (k, v) => { sets.push([k, v]); style[k] = v; };
  style.removeProperty = (k) => { delete style[k]; };
  const el = { style, isConnected: true, ownerDocument: { defaultView: globalThis }, getAnimations: () => [] };
  return { el, sets, step: async (ms) => { t += ms; const q = rafs.splice(0); q.forEach((f) => f(t)); await Promise.resolve(); } };
}

test('under reduced motion the dissolve lands at once with no mask applied', async () => {
  const { el, sets } = fakeEnv({ reduced: true });
  const { dissolveIn, dissolveOut } = await import(pathToFileURL(join(kit, 'motion.js')).href);
  const p = dissolveIn(el, 'dialog');
  assert.ok(p && typeof p.then === 'function');
  await p;
  const masked = sets.filter(([k, v]) => /mask/i.test(k) && v && v !== 'none');
  assert.deepEqual(masked, []);
  await dissolveOut(el, 'dialog');
  assert.deepEqual(sets.filter(([k, v]) => /mask/i.test(k) && v && v !== 'none'), []);
});

test('after a dissolve resolves no mask-image or transform is left', async () => {
  const env = fakeEnv({ reduced: false });
  const { dissolveIn } = await import(pathToFileURL(join(kit, 'motion.js')).href);
  let done = false;
  const p = dissolveIn(env.el, 'tooltip').then(() => { done = true; });
  for (let i = 0; i < 200 && !done; i++) await env.step(16);
  await p;
  for (const k of ['maskImage', 'webkitMaskImage', 'transform', 'translate']) {
    assert.ok(!env.el.style[k] || env.el.style[k] === 'none', `${k} left: ${env.el.style[k]}`);
  }
});

const motionMod = () => import(pathToFileURL(join(kit, 'motion.js')).href);

/** Step the fake clock until the promise settles, then return its value. */
async function settle(env, p) {
  let done = false;
  p.then(() => { done = true; });
  for (let i = 0; i < 200 && !done; i++) await env.step(16);
  return p;
}

test('levelCells(k) shows exactly k of the 64 cells, for every level', async () => {
  const { levelCells, MASKS } = await motionMod();
  for (let k = 0; k <= 64; k++) assert.equal(levelCells(k).length, k, `level ${k}`);
  assert.equal(MASKS.length, 65);
});

test('an overshooting curve never writes an undefined mask', async () => {
  const env = fakeEnv({ reduced: false, tokens: { '--sl-motion-enter': 'cubic-bezier(0.34, 1.56, 0.64, 1)' } });
  const { dissolveIn, MASKS } = await motionMod();
  await settle(env, dissolveIn(env.el, 'dialog'));
  const masks = env.sets.filter(([k]) => k === 'maskImage').map(([, v]) => v);
  assert.ok(masks.length > 1, 'the mask was applied during the run');
  for (const v of masks) assert.ok(v === '' || MASKS.includes(v), `unknown mask value: ${v}`);
  const offsets = env.sets.filter(([k, v]) => k === 'translate' && v).map(([, v]) => parseFloat(v.split(' ')[1]));
  for (const y of offsets) assert.ok(y >= 0 && y <= 6, `offset outside 0..6px: ${y}`);
});

test('a zero duration lands at once with no mask applied', async () => {
  const env = fakeEnv({ reduced: false, tokens: { '--sl-motion-mid': '0ms' } });
  const { dissolveIn } = await motionMod();
  assert.equal(await dissolveIn(env.el, 'dialog'), true);
  assert.deepEqual(env.sets.filter(([k]) => /mask/i.test(k)), []);
});

test('the kit transition is off during the run and restored after it', async () => {
  const env = fakeEnv({ reduced: false });
  env.el.style.transition = 'opacity 220ms';
  const { dissolveIn } = await motionMod();
  const p = dissolveIn(env.el, 'toast');
  assert.equal(env.el.style.transition, 'none');
  await settle(env, p);
  assert.equal(env.el.style.transition, 'opacity 220ms');
});

test('a second call cancels the first, which resolves false and leaves nothing behind', async () => {
  const env = fakeEnv({ reduced: false });
  const { dissolveIn, dissolveOut } = await motionMod();
  const first = dissolveIn(env.el, 'tooltip');
  await env.step(16);
  const second = dissolveOut(env.el, 'tooltip');
  assert.equal(await first, false);
  assert.equal(await settle(env, second), true);
  for (const k of ['maskImage', 'webkitMaskImage', 'translate', 'transition']) {
    assert.ok(!env.el.style[k], `${k} left: ${env.el.style[k]}`);
  }
});

test('gen:tokens output lists the new tokens in DESIGN.md and the generator', () => {
  const design = read('packages/ui-kit/agent/DESIGN.md');
  const gen = read('scripts/gen-design-md.mjs');
  for (const t of ['--sl-motion-shift-sm', '--sl-motion-shift-md', '--sl-motion-stagger']) {
    assert.ok(design.includes(t), `DESIGN.md lacks ${t}`);
    assert.ok(gen.includes(t), `generator lacks ${t}`);
  }
});

test('design-language and the catalog mention motion.js and the recipes', () => {
  const dl = read('docs/design-language.md');
  const cat = read('packages/ui-kit/agent/catalog.md');
  assert.match(dl, /motion\.js/);
  assert.match(cat, /motion\.js/);
  for (const r of ['dialog', 'toast', 'tooltip', 'segmented', 'disclosure', 'skeleton']) {
    assert.match(cat, new RegExp(r, 'i'));
  }
});

test('the showcase has a replayable demo of the motions', () => {
  const html = read('showcase/index.html');
  assert.match(html, /motion\.js/);
  assert.match(html, /dissolve(In|Out)/);
  assert.match(html, /replay/i);
});
