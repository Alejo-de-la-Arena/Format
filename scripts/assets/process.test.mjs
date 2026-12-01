import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import { processAssets, parseOptions } from './process.mjs';

test('base is a solid silhouette; shade halftones only the dark areas, aligned and deterministic', async () => {
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'format-halftone-test-'));
  const source = path.join(work, 'source');
  await fs.mkdir(source);
  // Columns: black | white | mid grey (darkness ≈ .5) | dark grey (darkness ≈ .75). Top band transparent.
  const data = Buffer.alloc(160 * 80 * 4);
  for (let y = 0; y < 80; y++) for (let x = 0; x < 160; x++) {
    const p = (y * 160 + x) * 4;
    data[p] = data[p + 1] = data[p + 2] = x < 40 ? 0 : x < 80 ? 255 : x < 120 ? 128 : 64;
    data[p + 3] = y < 20 ? 0 : 255;
  }
  await sharp(data, { raw: { width: 160, height: 80, channels: 4 } }).png().toFile(path.join(source, 'fixture.png'));
  const output = path.join(work, 'output');
  const manifest = await processAssets(source, output, { shadeThreshold: 0.6 });
  const small = manifest.assets[0].variants[0];
  const read = async (file) => {
    const { data: pixels, info } = await sharp(await fs.readFile(path.join(output, file))).raw().toBuffer({ resolveWithObject: true });
    return (x, y) => pixels[(y * info.width + x) * 4 + 3];
  };
  const base = await read(small.base.file);
  const shade = await read(small.shade.file);
  assert.equal(base(100, 20), 0, 'Transparent source stays transparent in base');
  for (const x of [100, 300, 500, 700]) assert.equal(base(x, 300), 255, 'Base is solid wherever the source is opaque');
  assert.equal(shade(100, 300), 255, 'Black is solid in shade');
  assert.equal(shade(300, 300), 0, 'White has no shade');
  const area = (x0) => { const v = []; for (let y = 250; y < 350; y++) for (let x = x0; x < x0 + 100; x++) v.push(shade(x, y)); return v; };
  assert.ok(area(500).every(a => a === 0), 'Mid grey under the threshold has no shade');
  assert.deepEqual([...new Set(area(650))].sort((a, b) => a - b), [0, 255], 'Dark grey above the threshold uses binary dots');
  assert.equal(manifest.assets[0].aspect, 2);
  assert.equal(manifest.shadeThreshold, 0.6);
  const bytes = await fs.readFile(path.join(output, small.shade.file));
  await processAssets(source, output, { shadeThreshold: 0.6 });
  assert.deepEqual(await fs.readFile(path.join(output, small.shade.file)), bytes);
  const lower = await processAssets(source, path.join(work, 'lower'), { shadeThreshold: 0.3 });
  const lowShade = await sharp(await fs.readFile(path.join(work, 'lower', lower.assets[0].variants[0].shade.file))).raw().toBuffer();
  const count = (buffer) => { let n = 0; for (let p = 3; p < buffer.length; p += 4) if (buffer[p]) n++; return n; };
  assert.ok(count(lowShade) > count(await sharp(bytes).raw().toBuffer()), 'Lower threshold shades more');
  const custom = await processAssets(source, path.join(work, 'custom'), { cell: 10 });
  assert.equal(custom.assets[0].variants[1].cell, 20);
  await assert.rejects(processAssets(source, source), /separate/);
  await assert.rejects(processAssets(source, path.join(work, 'invalid'), { cell: 0 }), /Cell/);
  await assert.rejects(processAssets(source, path.join(work, 'invalid-t'), { shadeThreshold: 1 }), /threshold/);
  await fs.copyFile(path.join(source, 'fixture.png'), path.join(source, 'fixture-base.png'));
  await assert.rejects(processAssets(source, path.join(work, 'collision')), /collides/);
});

test('CLI options', () => {
  assert.deepEqual(parseOptions(['--cell', '8', '--shade-threshold', '0.45']), { cell: 8, shadeThreshold: 0.45 });
  assert.deepEqual(parseOptions([]), {});
  assert.throws(() => parseOptions(['--shade-threshold']), /Missing/);
  assert.throws(() => parseOptions(['--other', '1']), /Unknown/);
});
