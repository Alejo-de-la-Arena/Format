import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(process.argv[2] ?? 'public/eclipse');
const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8'));
const credits = await fs.readFile(path.join(root, 'CREDITS.md'), 'utf8');
const EXPECTED = { 'curtain-left': 'top-left', 'curtain-right': 'top-right', 'valance-wide': 'top' };
assert.deepEqual(manifest.assets.map(a => a.id).sort(), Object.keys(EXPECTED).sort(), 'Only the two drops and the top valance');
for (const discarded of ['valance-folds', 'gathered-edge']) {
  assert.ok(!credits.includes(`Piezas: ${discarded}`) && !new RegExp(`Piezas:[^\\n]*${discarded}`).test(credits), `${discarded} still listed in CREDITS`);
}
const files = await fs.readdir(root);
assert.ok(!files.some(f => /(-silhouette|valance-folds|gathered-edge)/.test(f) || (/\.webp$/.test(f) && !/-(base|shade)-(800|1600)\.webp$/.test(f))), 'Stale files in folder');

const PIECE_LIMIT_800 = 8_000;
const sizes800 = {};
const readAlpha = async (file) => {
  const bytes = await fs.readFile(path.join(root, file));
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { bytes, data, info };
};
for (const asset of manifest.assets) {
  assert.equal(asset.anchor, EXPECTED[asset.id], `${asset.id}: anchor`);
  assert.deepEqual(asset.variants.map(v => v.size), [800, 1600]);
  assert.ok(manifest.sources.some(s => s.id === asset.source && s.license === 'CC0-1.0' && s.url.startsWith('https://commons.wikimedia.org/')));
  for (const variant of asset.variants) {
    assert.ok(Math.abs(variant.width / variant.height / asset.aspect - 1) < 0.01, `${asset.id}: aspect`);
    const layers = {};
    for (const role of ['base', 'shade']) {
      const { bytes, data, info } = await readAlpha(variant[role].file);
      assert.equal(bytes.length, variant[role].bytes);
      assert.equal(Math.max(info.width, info.height), variant.size);
      assert.equal(info.width, variant.width);
      assert.equal(info.height, variant.height);
      let opaque = 0, transparent = 0;
      for (let p = 0; p < data.length; p += 4) {
        assert.equal(data[p] + data[p + 1] + data[p + 2], 0, 'RGB must be black');
        assert.ok(data[p + 3] === 0 || data[p + 3] === 255, 'Alpha must be 1 bit');
        if (data[p + 3]) opaque++; else transparent++;
      }
      assert.ok(opaque > 0 && transparent > 0, 'Must contain ink and transparency');
      layers[role] = { data, opaque };
    }
    // Pixel-aligned: every shade pixel sits on the base, and shade is only part of it.
    for (let p = 3; p < layers.shade.data.length; p += 4) {
      if (layers.shade.data[p]) assert.equal(layers.base.data[p], 255, `${asset.id}: shade outside base`);
    }
    const coverage = layers.shade.opaque / layers.base.opaque;
    assert.ok(coverage > 0.05 && coverage < 0.6, `${asset.id}@${variant.size}: shade covers ${(coverage * 100).toFixed(0)}% of the base`);
    if (variant.size === 800) {
      sizes800[asset.id] = { bytes: variant.base.bytes + variant.shade.bytes, shadeCoverage: Number(coverage.toFixed(3)) };
      assert.ok(sizes800[asset.id].bytes < PIECE_LIMIT_800, `${asset.id}: base + shade at 800px exceeds 8 KB`);
    }
  }
}
let total = 0;
for (const file of files) total += (await fs.stat(path.join(root, file))).size;
assert.ok(total < 600_000, 'Whole public/eclipse folder exceeds 600 KB');
console.log(JSON.stringify({ pieces: manifest.assets.length, webps: manifest.assets.length * 4, shadeThreshold: manifest.shadeThreshold, per800: sizes800, totalFolderBytes: total, binaryAlpha: 'PASS', blackRGB: 'PASS', aligned: 'PASS', anchors: 'PASS', credits: 'PASS' }, null, 2));
