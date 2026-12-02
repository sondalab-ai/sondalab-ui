import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const kit = join(root, 'packages', 'ui-kit');
const read = (...p) => readFileSync(join(...p), 'utf8');

test('motion.js exports mountThinking, revealBlocks, loadMosaic', async () => {
  const m = await import('../packages/ui-kit/motion.js');
  for (const n of ['mountThinking', 'revealBlocks', 'loadMosaic']) {
    assert.equal(typeof m[n], 'function', n);
  }
});

test('motion.d.ts declares the three functions', () => {
  const d = read(kit, 'motion.d.ts');
  for (const n of ['mountThinking', 'revealBlocks', 'loadMosaic']) {
    assert.match(d, new RegExp(`function\\s+${n}\\b`), n);
  }
});

test('components.css defines .sl-thinking with role-vars and motion tokens only', () => {
  const css = read(kit, 'components.css');
  assert.match(css, /\.sl-thinking__cell\b/);
  assert.match(css, /\.sl-thinking\b(?!__)/);
  const rules = css.match(/[^{}]*\.sl-thinking[^{}]*\{[^}]*\}/g) || [];
  assert.ok(rules.length > 0);
  const body = rules.join('\n');
  assert.doesNotMatch(body, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(body, /\b(rgb|rgba|hsl|oklch)\(/);
  assert.doesNotMatch(body, /\b\d*\.?\d+m?s\b(?!\))/);
  assert.doesNotMatch(body, /--sl-accent|blur\(/);
});

test('motion.js keeps constants named and no literal colour', () => {
  const src = read(kit, 'motion.js');
  assert.match(src, /mountThinking/);
  assert.doesNotMatch(src, /#[0-9a-fA-F]{6}\b/);
  assert.doesNotMatch(src, /--sl-accent/);
});

test('agent-is-working entry is in the design language, catalog.md and catalog.json', () => {
  assert.match(read(root, 'docs', 'design-language.md'), /agent-is-working/);
  assert.match(read(kit, 'agent', 'catalog.md'), /agent-is-working/);
  assert.match(read(kit, 'agent', 'catalog.json'), /agent-is-working/);
});

test('catalog.json stays valid JSON', () => {
  JSON.parse(read(kit, 'agent', 'catalog.json'));
});

test('showcase has a demo of the three states', () => {
  const html = read(root, 'showcase', 'index.html');
  assert.match(html, /mountThinking/);
  assert.match(html, /revealBlocks/);
  assert.match(html, /loadMosaic/);
});

test('no DESIGN.md at the repo root', () => {
  assert.equal(existsSync(join(root, 'DESIGN.md')), false);
});

test('revealBlocks unhides every block under reduced motion and resolves', async () => {
  const { revealBlocks } = await import('../packages/ui-kit/motion.js');
  const saved = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  try {
    const mk = () => ({ style: {}, hidden: true, isConnected: true, ownerDocument: {} });
    const blocks = [mk(), mk(), mk()];
    const container = {
      style: {}, hidden: false, isConnected: true, ownerDocument: {},
      querySelector: () => null, querySelectorAll: () => [],
    };
    await revealBlocks(container, blocks);
    for (const b of blocks) assert.equal(b.hidden, false);
  } finally {
    if (saved === undefined) delete globalThis.matchMedia; else globalThis.matchMedia = saved;
  }
});
