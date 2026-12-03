import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dts = readFileSync(new URL('../packages/ui-kit/motion.d.ts', import.meta.url), 'utf8');
const js = readFileSync(new URL('../packages/ui-kit/motion.js', import.meta.url), 'utf8');

const sig = (name) => {
  const m = dts.match(new RegExp(`export\\s+declare\\s+function\\s+${name}\\s*\\(([^;]*?)\\)\\s*:\\s*([^;]+);`));
  return m && { params: m[1].replace(/\s+/g, ' ').trim(), ret: m[2].replace(/\s+/g, '') };
};

const names = ['selectSegment', 'openDisclosure', 'closeDisclosure', 'toggleDisclosure', 'swapContent'];

test('each named function is declared in motion.d.ts', () => {
  for (const n of names) assert.ok(sig(n), `${n} not declared`);
});

test('segmented and disclosure functions take one HTMLElement and return Promise<boolean>', () => {
  for (const n of ['selectSegment', 'openDisclosure', 'closeDisclosure', 'toggleDisclosure']) {
    const s = sig(n);
    assert.ok(s, `${n} not declared`);
    assert.match(s.params, /^\w+\s*:\s*HTMLElement,?$/, n);
    assert.equal(s.ret, 'Promise<boolean>', n);
  }
});

test('swapContent takes (el, update) and returns Promise<boolean>', () => {
  const s = sig('swapContent');
  assert.ok(s, 'swapContent not declared');
  assert.match(s.params, /^el\s*:\s*HTMLElement,\s*update\s*:\s*\(\s*\w+\s*:\s*HTMLElement\s*\)\s*=>\s*void,?$/);
  assert.equal(s.ret, 'Promise<boolean>');
});

test('the names are real runtime exports of motion.js', () => {
  for (const n of names) {
    assert.match(js, new RegExp(`export\\s+(async\\s+)?function\\s+${n}\\b`), n);
  }
});

test('existing declarations remain', () => {
  for (const n of ['dissolveIn', 'dissolveOut', 'openDialog', 'closeDialog', 'openToast', 'closeToast', 'openTooltip', 'closeTooltip', 'mountThinking', 'revealBlocks', 'loadMosaic', 'levelCells']) {
    assert.ok(sig(n), n);
  }
  assert.match(dts, /export declare const RECIPES/);
  assert.match(dts, /export declare const MASKS/);
});
