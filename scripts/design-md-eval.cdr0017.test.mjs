import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { score } = await import('./design-md-eval/score.mjs');

const page = (body) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>t</title></head><body>${body}</body></html>`;

const kitHtml = page(
  '<button class="sl-btn sl-btn--primary">Go</button><span class="sl-tag">x</span>',
);
const handHtml = page(
  '<div class="card hero"><button class="sl-fancy-btn">Go</button><i class="sl-made-up"></i></div>',
);

test('kit-class html scores classes > 0 and no unknown sl-*', async () => {
  const r = await score({ html: kitHtml, gaps: '' });
  assert.ok(r.classes > 0);
  assert.deepEqual(r.unknownSl, []);
});

test('hand-built html scores fewer classes and lists made-up sl-* classes', async () => {
  const k = await score({ html: kitHtml, gaps: '' });
  const h = await score({ html: handHtml, gaps: '' });
  assert.ok(h.classes < k.classes);
  assert.ok(h.unknownSl.includes('sl-fancy-btn'));
  assert.ok(h.unknownSl.includes('sl-made-up'));
});

test('unknownSl lists each made-up class once and no catalog class', async () => {
  const html = page(
    '<i class="sl-ghost sl-btn"></i><b class="sl-ghost"></b><u class="sl-ghost sl-tag"></u>',
  );
  const r = await score({ html, gaps: '' });
  assert.deepEqual(r.unknownSl, ['sl-ghost']);
});

test('classes counts distinct names only', async () => {
  const once = await score({ html: page('<b class="sl-btn"></b>'), gaps: '' });
  const many = await score({
    html: page('<b class="sl-btn"></b><i class="sl-btn"></i><u class="sl-btn sl-btn"></u>'),
    gaps: '',
  });
  assert.equal(many.classes, once.classes);
  assert.equal(once.classes, 1);
});

test('gaps counts non-empty lines after GAPS:', async () => {
  const none = await score({ html: kitHtml, gaps: '' });
  assert.equal(none.gaps, 0);
  const three = await score({
    html: kitHtml,
    gaps: 'GAPS:\n- one\n\n- two\n   \n- three\n',
  });
  assert.equal(three.gaps, 3);
});

test('audit returns numeric R and A and leaves no temp file', async () => {
  // Only the scorer's own names count: os.tmpdir() is shared with the whole
  // machine, and ads writes its ads-verify-* files there during every run.
  const ours = (f) => f.startsWith('.audit-tmp-') || f.startsWith('design-md-eval');
  const evalDir = join(root, 'scripts/design-md-eval');
  const before = new Set(readdirSync(tmpdir()).filter(ours));
  const r = await score({ html: kitHtml, gaps: '' });
  assert.equal(typeof r.audit.R, 'number');
  assert.equal(typeof r.audit.A, 'number');
  assert.ok(Number.isFinite(r.audit.R) && Number.isFinite(r.audit.A));
  assert.deepEqual(readdirSync(tmpdir()).filter((f) => ours(f) && !before.has(f)), []);
  assert.deepEqual(readdirSync(evalDir).filter(ours), []);
});

test('brief.md exists and package.json has the eval:design-md script', () => {
  const brief = readFileSync(join(root, 'scripts/design-md-eval/brief.md'), 'utf8');
  assert.ok(brief.trim().length > 0);
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.match(pkg.scripts['eval:design-md'], /scripts\/design-md-eval\/run\.mjs/);
});

test('npm test glob does not match the runner and still is node --test scripts/*.test.mjs', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.test, 'node --test scripts/*.test.mjs');
  const top = readdirSync(join(root, 'scripts')).filter((f) => /\.test\.mjs$/.test(f));
  assert.ok(!top.includes('run.mjs'));
});
