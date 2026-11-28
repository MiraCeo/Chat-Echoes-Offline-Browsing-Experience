import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

const view = JSON.parse(await readFile('data/private/memory-kernel/memory-view.json', 'utf8'));
const manifest = JSON.parse(await readFile('data/private/memory-kernel/source-manifest.json', 'utf8'));
assert.equal(manifest.schema, 'ceobe.memory-kernel-source/1');
assert.match(manifest.source, /memory-kernel[\\/]source$/);
assert.ok(existsSync('data/private/memory-kernel/source/overlay/validate-overlay.mjs'));
assert.equal(manifest.archive_sessions, 39, 'archive 39 个（含 1 条待接入）');
assert.equal(view.archive.total, 38, '内核 38 个（待接入那条没有 L1/L2/L4）');
assert.deepEqual(manifest.groups, { gq: 10, g1: 10, 'g-early': 11, lm: 7 });
assert.equal(manifest.view_schema, 'ceobe.memory-view/2');
assert.ok(Object.keys(manifest.hashes).length >= 8);
assert.ok(Object.values(manifest.hashes).every(value => /^[a-f0-9]{64}$/.test(value)));
console.log('PASS memory source: local kernel, manifest hashes, 39 archived / 38 in kernel and four groups');
