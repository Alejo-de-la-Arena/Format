// Diagnóstico de fluidez de la intro sobre un build de producción (next build + next start).
// 20 cargas seguidas de la home con caché vacía, CPU 6x y red Slow 3G. Por carga
// registra las marcas `intro:*` / `hero:*` (lib/intro-marks.ts): fases vistas, duración
// real de cada una, long tasks >50ms, frames lentos, remounts y errores.
//
// Uso:
//   FORMAT_PLAYWRIGHT=<ruta a playwright/index.mjs> FORMAT_PREVIEW_URL=http://127.0.0.1:4401 \
//   FORMAT_QA_LABEL=jungle node tests/intro-fluency.mjs
// Opcionales: FORMAT_QA_RUNS (20), FORMAT_QA_CPU (6), FORMAT_QA_NETWORK (slow3g|none),
// FORMAT_QA_WIDTH/HEIGHT (390x844), FORMAT_QA_OUT (artifacts/eclipse/intro-diagnostico).
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(process.env.FORMAT_PLAYWRIGHT).href);
const url = process.env.FORMAT_PREVIEW_URL ?? "http://127.0.0.1:4401";
const label = process.env.FORMAT_QA_LABEL ?? "intro";
const runs = Number(process.env.FORMAT_QA_RUNS ?? 20);
const cpu = Number(process.env.FORMAT_QA_CPU ?? 6);
const network = process.env.FORMAT_QA_NETWORK ?? "slow3g";
const width = Number(process.env.FORMAT_QA_WIDTH ?? 390);
const height = Number(process.env.FORMAT_QA_HEIGHT ?? 844);
const out = process.env.FORMAT_QA_OUT ?? "artifacts/eclipse/intro-diagnostico";
await mkdir(out, { recursive: true });

// Preset "Slow 3G" de Chrome DevTools.
const SLOW_3G = { offline: false, latency: 2000, downloadThroughput: 50000, uploadThroughput: 50000 };

function initScript() {
  window.__qa = { longTasks: [], frames: [], errors: [] };
  try {
    new PerformanceObserver((list) => window.__qa.longTasks.push(
      ...list.getEntries().map((e) => ({ start: Math.round(e.startTime), duration: Math.round(e.duration) })),
    )).observe({ type: "longtask", buffered: true });
  } catch { /* Sin longtask. */ }
  // Gaps entre frames mientras la intro está abierta: fluidez percibida.
  let last = 0;
  const frame = (t) => {
    const d = document.querySelector("[data-season-intro], dialog[aria-labelledby='season-welcome']");
    if (d?.open && last) window.__qa.frames.push({ t: Math.round(t), gap: Math.round(t - last) });
    last = t;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// GPU real por defecto (ANGLE/D3D11 en Windows, como Chrome de escritorio). Con
// FORMAT_QA_GPU=0 usa SwiftShader (WebGL por software, típico de CI headless).
const gpu = process.env.FORMAT_QA_GPU !== "0";
const launchOptions = gpu
  ? { headless: true, channel: "chromium", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] }
  : { headless: true, args: ["--enable-unsafe-swiftshader"] };
const report = { label, url, runs, cpu, network, gpu, viewport: { width, height }, loads: [] };

for (let i = 0; i < runs; i++) {
  // Navegador nuevo por carga = perfil temporal: caché HTTP, caché de shaders
  // de la GPU, sessionStorage y bfcache vacíos.
  const browser = await chromium.launch(launchOptions);
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addInitScript(initScript);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (network === "slow3g") await cdp.send("Network.emulateNetworkConditions", SLOW_3G);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  const consoleErrors = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") consoleErrors.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message.slice(0, 300)}`));

  const t0 = Date.now();
  let gotoError = null;
  try { await page.goto(url, { waitUntil: "commit", timeout: 180000 }); } catch (e) { gotoError = e.message; }
  // Hasta que termine (end/skip) o se descarte (decide sin open), máx. 150s.
  let timedOut = false;
  try {
    await page.waitForFunction(() => {
      const m = performance.getEntriesByType("mark").map((e) => e.name);
      return m.includes("intro:end") || (m.includes("intro:decide") && !m.includes("intro:open") && performance.now() > 0 && document.readyState === "complete");
    }, null, { timeout: 150000, polling: 250 });
    await page.waitForTimeout(500);
  } catch { timedOut = true; }
  // Primer scroll y espera al hero: listo, fallback estático o timeout del shader (máx. 45s).
  const scrollAt = await page.evaluate(() => Math.round(performance.now())).catch(() => null);
  for (let k = 0; k < 3; k++) { await page.mouse.wheel(0, 300).catch(() => {}); await page.waitForTimeout(250); }
  let heroSettled = true;
  try {
    await page.waitForFunction(() => performance.getEntriesByType("mark").some((m) =>
      ["hero:first-render-end", "hero:compile-timeout", "hero:static-only"].includes(m.name)), null, { timeout: 45000, polling: 250 });
    await page.waitForTimeout(1500);
  } catch { heroSettled = false; }
  const settledAt = await page.evaluate(() => Math.round(performance.now())).catch(() => null);

  const data = await page.evaluate(() => ({
    marks: performance.getEntriesByType("mark")
      .filter((m) => m.name.startsWith("intro:") || m.name.startsWith("hero:"))
      .map((m) => ({ name: m.name, t: Math.round(m.startTime), detail: m.detail ?? null })),
    nav: (() => { const n = performance.getEntriesByType("navigation")[0]; return n && { type: n.type, dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) }; })(),
    fonts: [...document.fonts].map((f) => `${f.family}:${f.status}`),
    qa: window.__qa,
    stored: Object.keys(sessionStorage).filter((k) => k.startsWith("format:visit-intro")),
  })).catch((e) => ({ error: e.message }));

  const marks = data.marks ?? [];
  const at = (name) => marks.find((m) => m.name === name)?.t ?? null;
  const phases = marks.filter((m) => m.name.startsWith("intro:phase:"));
  const start = at("intro:start");
  const end = at("intro:end");
  const phaseDurations = phases.map((p, k) => ({
    phase: p.name.slice("intro:phase:".length),
    nominalAt: p.detail?.at ?? null,
    realAt: start === null ? null : p.t - start,
    ms: (phases[k + 1]?.t ?? end ?? p.t) - p.t,
  }));
  const inIntro = (t) => start !== null && t >= (at("intro:mount") ?? start) && t <= (end ?? Infinity);
  const longTasks = (data.qa?.longTasks ?? []).filter((l) => l.duration > 50);
  // Tareas atribuibles al shader: contienen la llamada de compilación o el primer render.
  const heroAt = (name) => marks.find((m) => m.name === `hero:${name}`) ?? null;
  const compileStart = heroAt("compile-start");
  const renderStart = heroAt("first-render-start")?.t ?? null;
  const renderEnd = heroAt("first-render-end")?.t ?? null;
  const parallel = compileStart?.detail?.parallel ?? null;
  const overlaps = (l, a, b) => a !== null && l.start <= (b ?? a) && l.start + l.duration >= a;
  const isShader = (l) => overlaps(l, compileStart?.t ?? null, compileStart?.t ?? null) || overlaps(l, renderStart, renderEnd)
    || (parallel === false && overlaps(l, compileStart?.t ?? null, heroAt("compile-ready")?.t ?? null));
  // Causa de cada tarea larga del hero (cada etapa corre en su propia tarea).
  const contains = (l, name) => { const m = heroAt(name); return m !== null && m.t >= l.start && m.t <= l.start + l.duration; };
  const heroCause = (l) => isShader(l) ? "shader" : contains(l, "context-start") || contains(l, "context-end") ? "webgl-context"
    : contains(l, "three-ready") ? "three-eval" : null;
  const window_ = (l) => (inIntro(l.start) ? "intro" : scrollAt !== null && l.start >= (end ?? scrollAt) && l.start <= (settledAt ?? Infinity) ? "scroll" : "other");
  report.loads.push({
    run: i + 1,
    wallMs: Date.now() - t0,
    gotoError, timedOut,
    navigation: data.nav ?? null,
    mounts: marks.filter((m) => m.name === "intro:mount").length,
    unmounts: marks.filter((m) => m.name === "intro:unmount").length,
    opened: at("intro:open") !== null,
    started: start !== null,
    ended: end !== null,
    skipped: at("intro:skip") !== null,
    phasesSeen: phases.map((p) => p.name.slice("intro:phase:".length)),
    totalMs: start !== null && end !== null ? end - start : null,
    timeline: {
      mount: at("intro:mount"), decide: at("intro:decide"), open: at("intro:open"),
      fontsReady: at("intro:fonts-ready"), start, end,
      heroThreeImport: at("hero:three-import"), heroThreeReady: at("hero:three-ready"),
      heroCompileStart: at("hero:first-render-start"), heroCompileEnd: at("hero:first-render-end"),
    },
    phaseDurations,
    longTasks: longTasks.map((l) => ({ ...l, duringIntro: inIntro(l.start), window: window_(l), shader: isShader(l), heroCause: heroCause(l) })),
    heroLongTasksOver200: longTasks.filter((l) => l.duration > 200 && heroCause(l) && window_(l) !== "other").map((l) => ({ ...l, window: window_(l), cause: heroCause(l) })),
    shaderLongTasksOver200: longTasks.filter((l) => l.duration > 200 && isShader(l) && window_(l) !== "other").map((l) => ({ ...l, window: window_(l) })),
    hero: { settled: heroSettled, parallel, compileDeferred: heroAt("compile-deferred")?.t ?? null, compileStart: compileStart?.t ?? null,
      compileReady: heroAt("compile-ready")?.t ?? null, compileTimeout: heroAt("compile-timeout")?.t ?? null,
      renderStart, renderEnd, staticOnly: heroAt("static-only")?.t ?? null, scrollAt, settledAt },
    slowFrames: (data.qa?.frames ?? []).filter((f) => f.gap > 50),
    maxFrameGap: Math.max(0, ...(data.qa?.frames ?? []).map((f) => f.gap)),
    stored: data.stored ?? [],
    fonts: data.fonts ?? [],
    marks,
    consoleErrors,
    evaluateError: data.error ?? null,
  });
  const l = report.loads.at(-1);
  console.log(`[${label}] ${l.run}/${runs} ended=${l.ended} skipped=${l.skipped} mounts=${l.mounts} phases=${l.phasesSeen.length} total=${l.totalMs}ms maxGap=${l.maxFrameGap}ms longTasksIntro=${l.longTasks.filter((t) => t.duringIntro).length} shader>200=${l.shaderLongTasksOver200.length} hero>200=[${l.heroLongTasksOver200.map((t) => `${t.cause}:${t.duration}@${t.window}`).join(",")}] hero=${l.hero.renderEnd ? "ready" : l.hero.compileTimeout ? "timeout" : l.hero.settled ? "static" : "pending"} compile=${l.hero.compileReady && l.hero.compileStart ? l.hero.compileReady - l.hero.compileStart : "-"}ms wall=${l.wallMs}ms${timedOut ? " TIMEOUT" : ""}`);
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
  }).catch(() => null);
  if (i === 0) report.renderer = renderer;
  await browser.close();
}
await writeFile(`${out}/${label}.json`, JSON.stringify(report, null, 2));
console.log(`report: ${out}/${label}.json`);
