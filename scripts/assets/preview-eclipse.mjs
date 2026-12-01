import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const root = path.resolve('public/eclipse');
const destination = path.resolve(process.argv[2] ?? await fs.mkdtemp(path.join(os.tmpdir(), 'format-eclipse-qa-')));
await fs.mkdir(destination, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.md': 'text/plain; charset=utf-8' };
const server = http.createServer(async (request, response) => {
  try {
    const name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1) || '_preview.html';
    const file = path.resolve(root, name);
    if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
    const bytes = await fs.readFile(file);
    response.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' }).end(bytes);
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const width of [1440, 390, 360]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    await page.goto(`http://127.0.0.1:${server.address().port}/_preview.html`);
    await page.waitForFunction(() => document.querySelectorAll('figure').length === 3 && document.querySelectorAll('.frame .layers').length === 6);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.fonts.check('700 16px Inter')), true, 'Inter loaded');
    await page.evaluate(async () => {
      const manifest = await fetch('manifest.json').then(r => r.json());
      await Promise.all(manifest.assets.flatMap(a => a.variants.flatMap(v => [v.base, v.shade])).map(async v => {
        const image = new Image();
        image.src = v.file;
        await image.decode();
      }));
    });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Horizontal overflow');
    assert.equal(await page.locator('.layers').evaluateAll(nodes => nodes.every(node => {
      const before = getComputedStyle(node, '::before');
      const after = getComputedStyle(node, '::after');
      return before.maskImage !== 'none' && after.maskImage !== 'none' && before.backgroundColor === 'rgb(232, 220, 196)' && after.backgroundColor === 'rgb(122, 58, 6)';
    })), true, 'Mask layers/colors');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'A');
    assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
    await page.locator('h1').click();
    // Composición: caídas a los costados desde arriba, cenefa arriba de todo, dentro de cada hero.
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.frame')].every(frame => {
      const f = frame.getBoundingClientRect();
      const piece = id => frame.querySelector(`[data-piece="${id}"]`).getBoundingClientRect();
      const [l, r, v] = [piece('curtain-left'), piece('curtain-right'), piece('valance-wide')];
      return Math.abs(l.top - f.top) < 2 && Math.abs(r.top - f.top) < 2 && Math.abs(v.top - f.top) < 2
        && l.left <= f.left + 1 && r.right >= f.right - 1 && Math.abs(v.width - f.width) < 3
        && Math.abs(f.width / f.height - (frame.dataset.hero === '1440' ? 1440 / 822 : 390 / 766)) < 0.01;
    })), true, 'Composition anchors');
    await page.screenshot({ path: path.join(destination, `preview-${width}.png`), fullPage: true });
    await page.locator('#composition-title').locator('..').screenshot({ path: path.join(destination, `composition-${width}.png`) });
    assert.deepEqual(errors, []);
    console.log(`${width}px: PASS, three pieces, composition anchored, masks loaded, no overflow, keyboard focus, no console errors/warnings`);
    await page.close();
  }
  console.log(`Screenshots: ${destination}`);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
