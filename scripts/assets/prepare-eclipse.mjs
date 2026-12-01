import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { processAssets, parseOptions } from './process.mjs';

// Traced crops in a 1000px-wide reference of the original artwork.
// Three extracts from two historical designs, not three original works.
// `anchor`: the corner/edge each piece hangs from when framing the hero.
const sources = [
  { id: 'chenavard', file: 'Design for a Theater Curtain MET DP841161.jpg', author: 'Aimé Chenavard (1798–1838)', date: '1818–1838', museum: 'The Metropolitan Museum of Art, 58.601.2', museumUrl: 'https://www.metmuseum.org/art/collection/search/395676', sha256: '35992102adffc042e219a780a9f400641db2b80055173c75422b407d69396428' },
  { id: 'ciceri', file: 'Design for a Stage Curtain MET DP809810.jpg', author: 'Eugène Cicéri (1813–1890)', date: '1830–1890', museum: 'The Metropolitan Museum of Art, 53.529.48', museumUrl: 'https://www.metmuseum.org/art/collection/search/357871', sha256: '03fbfd7e6528971d9b8be686e2e422dc76064b3fc18f6e5d362873c03648aea6' },
];
const pieces = [
  { id: 'curtain-left', label: 'Caída izquierda', source: 'chenavard', anchor: 'top-left', points: [[40,270],[200,270],[210,300],[200,360],[180,420],[148,463],[100,493],[65,509],[76,536],[87,551],[92,580],[96,635],[92,700],[92,760],[82,815],[70,848],[58,825],[45,760],[40,680],[37,600],[38,550],[34,515]] },
  { id: 'curtain-right', label: 'Caída derecha', source: 'chenavard', anchor: 'top-right', points: [[760,275],[950,275],[957,800],[942,873],[925,880],[901,850],[888,760],[877,670],[876,600],[874,575],[881,558],[885,546],[869,544],[840,520],[810,465],[780,400],[766,340]] },
  { id: 'valance-wide', label: 'Cenefa superior', source: 'ciceri', anchor: 'top', points: [[52,74],[838,78],[838,195],[816,186],[780,175],[738,160],[700,144],[663,128],[633,113],[618,93],[602,110],[567,120],[520,126],[469,130],[421,129],[369,124],[320,115],[283,104],[267,93],[251,111],[218,126],[180,141],[140,158],[99,178],[51,199]] },
];

const work = await fs.mkdtemp(path.join(os.tmpdir(), 'format-eclipse-'));
const input = path.join(work, 'input');
await fs.mkdir(input);
for (const source of sources) {
  const query = new URL('https://commons.wikimedia.org/w/api.php');
  query.search = new URLSearchParams({ action: 'query', titles: `File:${source.file}`, prop: 'imageinfo', iiprop: 'url|extmetadata', format: 'json' });
  const response = await fetch(query);
  if (!response.ok) throw new Error(`Commons metadata: ${response.status}`);
  const result = await response.json();
  const info = Object.values(result.query.pages)[0].imageinfo?.[0];
  if (info?.extmetadata?.LicenseShortName?.value !== 'CC0' || !/^https?:\/\/creativecommons.org\/publicdomain\/zero\/1\.0\/(?:deed\.[a-z-]+)?$/.test(info.extmetadata.LicenseUrl?.value ?? '')) {
    throw new Error(`Discarded: license cannot be verified for ${source.file}`);
  }
  const download = await fetch(info.url);
  if (!download.ok) throw new Error(`Commons image: ${download.status}`);
  source.bytes = Buffer.from(await download.arrayBuffer());
  if (source.sha256 !== createHash('sha256').update(source.bytes).digest('hex')) throw new Error(`Original changed: ${source.file}. Review source before updating its checksum.`);
  source.url = info.descriptionurl;
  source.download = info.url.split('?')[0];
  source.license = 'CC0-1.0';
  source.licenseUrl = 'https://creativecommons.org/publicdomain/zero/1.0/';
}

for (const piece of pieces) {
  const source = sources.find(s => s.id === piece.source);
  const meta = await sharp(source.bytes).metadata();
  const scale = meta.width / 1000;
  const points = piece.points.map(([x, y]) => [Math.round(x * scale), Math.round(y * scale)]);
  const left = Math.min(...points.map(p => p[0]));
  const top = Math.min(...points.map(p => p[1]));
  const width = Math.max(...points.map(p => p[0])) - left + 1;
  const height = Math.max(...points.map(p => p[1])) - top + 1;
  const polygon = points.map(([x, y]) => `${x - left},${y - top}`).join(' ');
  const mask = Buffer.from(`<svg width="${width}" height="${height}"><polygon points="${polygon}" fill="white"/></svg>`);
  const { data } = await sharp(source.bytes).extract({ left, top, width, height }).ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }]).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  // Stretch the cloth's 2nd–98th percentile range, keeping bright folds porous.
  const values = [];
  for (let p = 0; p < data.length; p += 4) {
    const grey = Math.round(0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]);
    data[p] = data[p + 1] = data[p + 2] = grey;
    if (data[p + 3] >= 128) values.push(grey);
  }
  values.sort((a, b) => a - b);
  const low = values[Math.floor(values.length * 0.02)];
  const high = values[Math.floor(values.length * 0.98)];
  for (let p = 0; p < data.length; p += 4) {
    const value = Math.round(35 + 195 * Math.max(0, Math.min(1, (data[p] - low) / Math.max(1, high - low))));
    data[p] = data[p + 1] = data[p + 2] = value;
  }
  await sharp(data, { raw: { width, height, channels: 4 } }).png().toFile(path.join(input, `${piece.id}.png`));
}
const args = process.argv.slice(2);
const positional = args[0] && !args[0].startsWith('--') ? args.shift() : 'public/eclipse';
const options = parseOptions(args);
const destination = path.resolve(positional);
// Earlier runs leave other layer names or discarded pieces behind: start clean.
await fs.mkdir(destination, { recursive: true });
for (const file of await fs.readdir(destination)) if (file.endsWith('.webp')) await fs.rm(path.join(destination, file));
const manifest = await processAssets(input, destination, options);
manifest.sources = sources.map(source => Object.fromEntries(Object.entries(source).filter(([key]) => key !== 'bytes')));
for (const asset of manifest.assets) {
  const piece = pieces.find(p => p.id === asset.id);
  asset.label = piece.label;
  asset.source = piece.source;
  asset.anchor = piece.anchor;
  asset.cropReferenceWidth = 1000;
  asset.cropPolygon = piece.points;
}
await fs.writeFile(path.join(destination, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const credits = `# Telones de Eclipse\n\nTres recortes de dos diseños históricos de telón de teatro. No son tres obras originales.\n\n` + sources.map(s => `## ${s.id}\n\n- Obra: ${s.file}\n- Autor: ${s.author}. Fecha: ${s.date}.\n- Colección: ${s.museum}.\n- Fuente: ${s.url}\n- Museo: ${s.museumUrl}\n- Archivo: ${s.download}\n- Licencia de la imagen: CC0 1.0, ${s.licenseUrl}\n- Verificación: ficha de Commons y metadatos imageinfo/extmetadata (LicenseShortName y LicenseUrl); comprobados al generar.\n- SHA-256 del original: ${s.sha256}\n- Piezas: ${pieces.filter(p => p.source === s.id).map(p => p.id).join(', ')}.\n`).join('\n') + `\n## Tratamiento\n\nRecorte manual del contorno, grises y contraste por percentiles. Dos capas por pieza, del mismo tamaño y alineadas píxel a píxel: base (silueta sólida, sin trama; en el sitio, crema #E8DCC4) y shade (trama de puntos sólo en las zonas oscuras del grabado, pliegues y sombras, por encima del umbral --shade-threshold; en el sitio, cobre #7A3A06 sobre la base). Negro puro; alpha binario (0/255). WebP lossless. Tamaños de 800 y 1600px en el lado largo; celda de 6px a 800 y 12px a 1600.\n\n## Descartes\n\n- Cenefa con pliegues (Cicéri): se leía como banderín; retirada.\n- Borde recogido (Chenavard): corte raro arriba a la izquierda; retirado.\n- Wellcome M0016872: Commons indica CC BY 4.0; no cumple el filtro PD/CC0.\n- Curtain-939464.jpg: CC0 verificada, pero no permite extraer cenefas o recogidos; descartada por composición.\n- Practical drapery cutting and designing (1897): PD verificado en Commons; descartado por resolución y contexto doméstico.\n\n## Reproducir\n\nDesde la raíz: node scripts/assets/prepare-eclipse.mjs [destino] [--cell 6] [--shade-threshold 0.5]\n\nProcesador genérico: node scripts/assets/process.mjs <origen> <destino> [--cell 6] [--shade-threshold 0.5]\n\nRequiere Node 22 y sharp (disponible en las dependencias locales de Next). La preparación descarga las fuentes y comprueba CC0; los originales y recortes intermedios quedan en una carpeta temporal. No hubo un procesador de Jungle en las ramas disponibles: se creó uno nuevo, sin compatibilidad previa que verificar.\n`;
await fs.writeFile(path.join(destination, 'CREDITS.md'), credits);
await fs.appendFile(path.join(destination, 'CREDITS.md'), '\n## Tipografía de la lámina\n\nInter, Rasmus Andersson / Inter Project Authors. SIL Open Font License 1.1 (INTER-LICENSE.txt). Subconjunto latin de la fuente variable ya usada por el sitio mediante next/font/google; copia del archivo local de build, sin cambios. Fuente y licencia: https://github.com/google/fonts/tree/main/ofl/inter . Esta fuente es un recurso auxiliar de la lámina, no una imagen de telón.\n');
console.log(`Generated ${pieces.length} pieces. Intermediate sources: ${work}`);
