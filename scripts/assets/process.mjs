import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/**
 * Two binary-alpha layers per piece, pixel-aligned, black RGB (tinted on the site
 * with CSS masks):
 *   <id>-base-<size>.webp   solid silhouette, no halftone (cream on the site).
 *   <id>-shade-<size>.webp  halftone of the engraving's dark areas only (copper on the
 *                           site). A cell gets a dot only if its mean darkness exceeds
 *                           `shadeThreshold`; dot area grows from 0 at the threshold
 *                           to a solid cell at full darkness.
 * `cell` is measured at the 800px long-edge size.
 */
export async function processAssets(source, destination, { cell = 6, shadeThreshold = 0.5 } = {}) {
  if (!Number.isInteger(cell) || cell < 2 || cell > 64) throw new Error('Cell must be an integer from 2 to 64.');
  if (!Number.isFinite(shadeThreshold) || shadeThreshold < 0 || shadeThreshold >= 1) throw new Error('Shade threshold must be a number from 0 to below 1.');
  const input = await fs.realpath(source);
  const output = path.resolve(destination);
  await fs.mkdir(output, { recursive: true });
  const resolvedOutput = await fs.realpath(output);
  if (input === resolvedOutput || resolvedOutput.startsWith(input + path.sep) || input.startsWith(resolvedOutput + path.sep)) {
    throw new Error('Source and destination must be separate, non-nested folders.');
  }
  const files = (await fs.readdir(input, { withFileTypes: true }))
    .filter(f => f.isFile() && /\.(png|jpe?g|webp|tiff?)$/i.test(f.name)).map(f => f.name).sort();
  if (!files.length) throw new Error('No supported images in source folder.');
  const ids = files.map(f => path.parse(f).name);
  if (new Set(ids.map(id => id.toLowerCase())).size !== ids.length) throw new Error('Duplicate image basenames.');
  const outputNames = ids.flatMap(id => ['base', 'shade'].map(role => `${id.toLowerCase()}-${role}`));
  if (new Set([...outputNames, ...ids.map(id => id.toLowerCase())]).size !== outputNames.length + ids.length) {
    throw new Error('Image basename collides with a base/shade output.');
  }
  const assets = [];
  for (const [index, file] of files.entries()) {
    const variants = [];
    for (const size of [800, 1600]) {
      const { data, info } = await sharp(path.join(input, file)).rotate().toColourspace('srgb').ensureAlpha()
        .resize(size, size, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
      const { width, height } = info;
      const base = Buffer.alloc(width * height * 4);
      const shade = Buffer.alloc(base.length);
      const step = cell * size / 800;
      for (let cy = 0; cy < height; cy += step) {
        for (let cx = 0; cx < width; cx += step) {
          let darkness = 0, count = 0;
          for (let y = cy; y < Math.min(cy + step, height); y++) {
            for (let x = cx; x < Math.min(cx + step, width); x++) {
              const p = (y * width + x) * 4;
              if (data[p + 3] < 128) continue;
              darkness += 1 - (0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]) / 255;
              count++;
            }
          }
          const density = count ? darkness / count : 0;
          const coverage = Math.max(0, (density - shadeThreshold) / (1 - shadeThreshold));
          const radiusSquared = coverage * step * step / Math.PI;
          for (let y = cy; y < Math.min(cy + step, height); y++) {
            for (let x = cx; x < Math.min(cx + step, width); x++) {
              const p = (y * width + x) * 4;
              if (data[p + 3] < 128) continue;
              base[p + 3] = 255;
              if (coverage <= 0) continue;
              const distance = (x + 0.5 - cx - step / 2) ** 2 + (y + 0.5 - cy - step / 2) ** 2;
              if (coverage >= 0.99 || distance <= radiusSquared) shade[p + 3] = 255;
            }
          }
        }
      }
      const variant = { size, width, height, cell: step };
      for (const [role, pixels] of [['base', base], ['shade', shade]]) {
        const name = `${ids[index]}-${role}-${size}.webp`;
        const bytes = await sharp(pixels, { raw: { width, height, channels: 4 } })
          .webp({ lossless: true, effort: 6 }).toBuffer();
        await fs.writeFile(path.join(output, name), bytes);
        variant[role] = { file: name, bytes: bytes.length };
      }
      variants.push(variant);
    }
    const { width, height } = variants[0];
    assets.push({ id: ids[index], sourceFile: file, aspect: Number((width / height).toFixed(4)), variants });
  }
  const manifest = {
    version: 2,
    format: 'lossless WebP / RGB 0,0,0 / alpha 0 or 255',
    layers: 'base (solid silhouette, cream #E8DCC4) under shade (dark-area halftone, copper #7A3A06); same size, pixel-aligned',
    sizing: 'longest edge',
    cellAt800: cell,
    shadeThreshold,
    assets,
  };
  await fs.writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

/** Parses `[--cell N] [--shade-threshold X]` after the positional arguments. */
export function parseOptions(args) {
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const [flag, value] = [args[i], args[i + 1]];
    if (value === undefined) throw new Error(`Missing value for ${flag}.`);
    if (flag === '--cell') options.cell = Number(value);
    else if (flag === '--shade-threshold') options.shadeThreshold = Number(value);
    else throw new Error(`Unknown option ${flag}.`);
  }
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    if (args.length < 2) throw new Error('Usage: node scripts/assets/process.mjs <source-folder> <destination-folder> [--cell 6] [--shade-threshold 0.5]');
    const manifest = await processAssets(args[0], args[1], parseOptions(args.slice(2)));
    console.log(`Processed ${manifest.assets.length} assets into ${path.resolve(args[1])}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
