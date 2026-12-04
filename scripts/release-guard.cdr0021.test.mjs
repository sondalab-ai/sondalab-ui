import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');
const pkg = JSON.parse(read('packages/ui-kit/package.json'));
const readme = read('packages/ui-kit/README.md');

test('package.json keeps its identity fields and a semver version', () => {
  assert.equal(pkg.name, '@sondalab/ui-kit');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.bin['sl-audit'], './agent/sl-audit.mjs');
  assert.equal(pkg.exports['./motion.js'], './motion.js');
  assert.ok(pkg.files.includes('README.md'));
  assert.equal(pkg.peerDependencies.vgpu, '^0.3.1');
});

test('README keeps exactly one 0.45.0 changelog entry', () => {
  assert.equal(readme.split('**0.45.0 —').length - 1, 1);
});

test('the 0.46.0 entry, when present, is single and sits above 0.45.0', () => {
  const n = readme.split('**0.46.0 —').length - 1;
  assert.ok(n <= 1);
  if (n === 1) {
    assert.ok(readme.indexOf('**0.46.0 —') < readme.indexOf('**0.45.0 —'));
  }
});
